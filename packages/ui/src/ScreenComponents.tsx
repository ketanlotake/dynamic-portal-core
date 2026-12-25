'use client';
import { memo, use, useEffect, useMemo } from 'react';
import { useFormState, useWatch } from 'react-hook-form';
import { Alert, Grid } from '@mui/material';
import {
    evaluateRule,
    referencedFields,
    isComponentType,
    isInput,
    applyInputStates,
    type ComponentNode,
} from '@portal/engine';
import {
    RunningCallsContext,
    HiddenInputsContext,
    useScreenContext,
    useFieldValues,
} from './ScreenContext.tsx';
import { textOrUndefined } from './InputFields.tsx';
import { gridSize, componentRegistry } from './componentRegistry.tsx';

/** Draws the components with these ids, in order; each one draws its own children the same way. */
export function ScreenComponents({ ids }: { ids: readonly string[] }) {
    const { nodes } = useScreenContext().screen;
    return ids.map((id) => <ScreenComponent key={id} node={nodes.get(id)!} />);
}

/** What one component reads, besides its own input. Effects, checks and the default are not drawn. */
function fieldsUsedBy(node: ComponentNode): string[] {
    const usedFields = referencedFields({
        ...node,
        on: undefined,
        validations: undefined,
        default: undefined,
    });
    if (node.keepLabel) usedFields.push(node.id, `${node.id}Label`);
    return usedFields;
}

/** One component. Typing re-draws it only when a field it reads or its own error changes. */
const ScreenComponent = memo(function ScreenComponent({ node }: { node: ComponentNode }) {
    const { control } = useScreenContext();
    const calls = node.on?.change?.some((e) => 'call' in e);
    const isLoading = !!calls && use(RunningCallsContext).includes(node.id);
    const usedFields = useMemo(() => fieldsUsedBy(node), [node]);
    const values = useFieldValues(usedFields);
    const { errors } = useFormState({ control, name: node.id });
    if (!evaluateRule(node.visible, values, true)) return null;
    return (
        <Grid id={`c-${node.id}`} size={gridSize(node)}>
            {isComponentType(node.type) ? (
                componentRegistry[node.type]({
                    node,
                    values,
                    required: isInput(node) && evaluateRule(node.required, values),
                    disabled: evaluateRule(node.disabled, values),
                    readOnly: node.value !== undefined,
                    error: errors[node.id] && String(errors[node.id]?.message ?? 'Invalid'),
                    help: isLoading ? 'Loading…' : textOrUndefined(node.help),
                    children: <ScreenComponents ids={node.childIds} />,
                })
            ) : (
                <Alert severity="warning">Unknown component type “{node.type}”</Alert>
            )}
        </Grid>
    );
});

/** Keeps hidden, disabled and computed inputs as `applyInputStates` says they are. Draws nothing. */
export function InputStateUpdater({ nodes }: { nodes: readonly ComponentNode[] }) {
    const { screen, control, context, initialValues, setHidden, setValue, getValues, clearMessages } =
        useScreenContext();
    const hidden = use(HiddenInputsContext);
    // Re-draws, and so runs the effect, when a field one of these rules or expressions reads changes.
    useWatch({ control, name: useMemo(() => fieldsDecidingState(nodes), [nodes]) });
    useEffect(() => {
        const currentValues = getValues();
        const next = applyInputStates(screen, currentValues, initialValues, context);
        for (const { id, value } of nodes) {
            if (value === undefined && !next.locked.has(id)) continue;
            if (next.values[id] === (currentValues[id] ?? null)) continue;
            setValue(id, next.values[id]);
            clearMessages(id);
        }
        if (String([...next.hidden]) !== String([...hidden])) setHidden(next.hidden);
    });
    return null;
}

const fieldsDecidingState = (nodes: readonly ComponentNode[]) => [
    '$none',
    ...referencedFields(nodes.map((c) => [c.visible, c.disabled, c.value])),
];
