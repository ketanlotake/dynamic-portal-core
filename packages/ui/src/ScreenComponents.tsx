'use client';
import { memo, use, useEffect, useMemo } from 'react';
import { useFormState, useWatch } from 'react-hook-form';
import { Alert, Grid } from '@mui/material';
import { evaluate, fieldsRead, isComponentType, isInput, settle, type TreeNode } from '@portal/engine';
import { CallingContext, HiddenContext, useScreen, useValues } from './ScreenContext.tsx';
import { str } from './InputFields.tsx';
import { gridSize, registry } from './componentRegistry.tsx';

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
    const calls = node.on?.change?.some((e) => 'call' in e);
    const calling = !!calls && use(CallingContext).includes(node.id);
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
                    help: calling ? 'Loading…' : str(node.help),
                    children: <Nodes ids={node.childIds} />,
                })
            ) : (
                <Alert severity="warning">Unknown component type “{node.type}”</Alert>
            )}
        </Grid>
    );
});

/** Keeps hidden, disabled and computed inputs as `settle` says they are. Draws nothing. */
export function Settle({ nodes }: { nodes: readonly TreeNode[] }) {
    const { screen, control, context, start, setHidden, setValue, getValues, clearMessages } = useScreen();
    const hidden = use(HiddenContext);
    // Re-draws, and so runs the effect, when a field one of these rules or expressions reads changes.
    useWatch({ control, name: useMemo(() => settleReads(nodes), [nodes]) });
    useEffect(() => {
        const now = getValues();
        const next = settle(screen, now, start, context);
        for (const { id, value } of nodes) {
            if (value === undefined && !next.locked.has(id)) continue;
            if (next.values[id] === (now[id] ?? null)) continue;
            setValue(id, next.values[id]);
            clearMessages(id);
        }
        if (String([...next.hidden]) !== String([...hidden])) setHidden(next.hidden);
    });
    return null;
}

const settleReads = (nodes: readonly TreeNode[]) => [
    '$none',
    ...fieldsRead(nodes.map((c) => [c.visible, c.disabled, c.value])),
];
