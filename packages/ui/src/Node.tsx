'use client';
import { memo, useEffect, useMemo } from 'react';
import { useFormState } from 'react-hook-form';
import { Alert, Grid } from '@mui/material';
import { evaluate, fieldsRead, isComponentType, isInput, withComputed, type TreeNode } from '@portal/engine';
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

/** Keeps the computed (`value`) fields equal to their expressions. Draws nothing. */
export function Computed({ nodes }: { nodes: readonly TreeNode[] }) {
    const { screen, context, setValue, getValues } = useScreen();
    // Re-draws, and so runs the effect, when a field an expression reads changes.
    useValues(useMemo(() => fieldsRead(nodes.map((c) => c.value)), [nodes]));
    useEffect(() => {
        const now = getValues();
        const next = withComputed(screen, now, context);
        for (const { id } of nodes) if (next[id] !== (now[id] ?? null)) setValue(id, next[id]);
    });
    return null;
}
