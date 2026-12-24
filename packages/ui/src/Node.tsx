'use client';
import { memo, useEffect, useMemo } from 'react';
import { useFormState } from 'react-hook-form';
import { Alert, Grid } from '@mui/material';
import { compute, evaluate, fieldsRead, isComponentType, isInput, type TreeNode } from '@portal/engine';
import { useScreen, useValues } from './context.tsx';
import { gridSize, registry } from './registry.tsx';

/** Draws the components with these ids, in order; each one draws its own children the same way. */
export function Nodes({ ids }: { ids: readonly string[] }) {
    const { nodes } = useScreen().screen;
    return ids.map((id) => <Node key={id} node={nodes.get(id)!} />);
}

/** What one component reads, besides its own input. Effects, checks and the default are not drawn. */
function readsOf(node: TreeNode): string[] {
    const reads = fieldsRead({ ...node, on: undefined, validations: undefined, default: undefined });
    if (node.keepLabel) reads.push(node.id, `${node.id}Label`);
    return reads;
}

/** One component. Typing re-draws it only when a field it reads or its own error changes. */
const Node = memo(function Node({ node }: { node: TreeNode }) {
    const { control } = useScreen();
    const reads = useMemo(() => readsOf(node), [node]);
    const values = useValues(reads);
    const { errors } = useFormState({ control, name: node.id });
    if (!evaluate(node.visible, values, true)) return null;
    return (
        <Grid id={`c-${node.id}`} size={gridSize(node)}>
            {isComponentType(node.type) ? (
                registry[node.type]({
                    node,
                    values,
                    required: isInput(node) && evaluate(node.required, values),
                    disabled: evaluate(node.disabled, values),
                    readOnly: node.value !== undefined,
                    error: errors[node.id] && String(errors[node.id]?.message ?? 'Invalid'),
                    children: <Nodes ids={node.childIds} />,
                })
            ) : (
                <Alert severity="warning">Unknown component type “{node.type}”</Alert>
            )}
        </Grid>
    );
});

/** Keeps one computed (`value`) field equal to its expression. Draws nothing. */
export function Computed({ node }: { node: TreeNode }) {
    const { setValue, getValues } = useScreen();
    const reads = useMemo(() => fieldsRead(node.value), [node]);
    const next = compute(node.value, useValues(reads)) ?? null;
    useEffect(() => {
        if (next !== (getValues(node.id) ?? null)) setValue(node.id, next);
    }, [node.id, next, getValues, setValue]);
    return null;
}
