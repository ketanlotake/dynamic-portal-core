'use client';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { Alert, Box, Button, Grid, Stack, Typography } from '@mui/material';
import { isField, validate } from '@/core/fields.ts';
import { evaluate } from '@/core/rules.ts';
import type { Component, Screen } from '@/core/schema.ts';
import { gridSize, registry } from './registry.tsx';

type Props = {
    screen: Screen;
    tenant: string;
    product: string;
    /** Rule context ($tenant, $product…) — never sent back. */
    context: Record<string, unknown>;
    /** Saved data of the instance, used as defaults and by display components. */
    saved: Record<string, unknown>;
    instance?: string;
};

type Values = Record<string, unknown>;

/**
 * Draws any screen from its definition. It knows no screen, tenant or product: components come
 * from the registry, rules from the definition, and actions go to the one action endpoint.
 */
export function ScreenRenderer({ screen, tenant, product, context, saved, instance }: Props) {
    const router = useRouter();
    const { control, getValues, setError, clearErrors, formState } = useForm<Values>({ defaultValues: saved });
    const typed = useWatch({ control });
    const values = { ...context, ...saved, ...typed };
    const [busy, setBusy] = useState<string>();
    const [message, setMessage] = useState<string>();

    async function run(actionId: string) {
        const action = screen.actions.find((a) => a.id === actionId)!;
        const data = getValues();
        clearErrors();
        setMessage(undefined);
        if (action.validate) {
            const errors = validate(screen.components, data, { ...context, ...saved });
            if (show(errors)) return;
        }
        setBusy(actionId);
        try {
            const response = await fetch(`/api/${tenant}/${product}/action`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ screen: screen.id, action: actionId, instance, data }),
            });
            const result = await response.json();
            if (response.status === 422) return void show(result.errors);
            if (!response.ok) return setMessage(result.error ?? 'Something went wrong');
            // No next screen = stay here and reload saved data (e.g. a handler's result).
            const target = result.next ?? screen.id;
            router.push(`/${tenant}/${product}/${target}?i=${result.instance}`);
            if (!result.next) router.refresh();
        } catch {
            setMessage('Network error, please try again');
        } finally {
            setBusy(undefined);
        }
    }

    function show(errors: Record<string, string>) {
        const entries = Object.entries(errors);
        for (const [id, text] of entries) setError(id, { message: text });
        if (entries.length) document.getElementById(`field-${entries[0]![0]}`)?.querySelector('input')?.focus();
        return entries.length > 0;
    }

    const errors = Object.fromEntries(
        Object.entries(formState.errors).map(([k, v]) => [k, typeof v?.message === 'string' ? v.message : 'Invalid']),
    );

    return (
        <Stack spacing={3} component="form" noValidate onSubmit={(e) => e.preventDefault()}>
            <Typography variant="h4" component="h1">
                {screen.title}
            </Typography>
            {message && <Alert severity="error">{message}</Alert>}
            <Grid container spacing={3}>
                <Nodes nodes={screen.components} control={control} values={values} errors={errors} />
            </Grid>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {screen.actions
                    .filter((a) => evaluate(a.visible, values, true))
                    .map((a) => (
                        <Button
                            key={a.id}
                            variant={a.variant}
                            size="large"
                            disabled={!!busy}
                            onClick={() => run(a.id)}
                            sx={{ minWidth: 120, minHeight: 44 }}
                        >
                            {busy === a.id ? 'Please wait…' : a.label}
                        </Button>
                    ))}
            </Box>
        </Stack>
    );
}

function Nodes(props: {
    nodes: readonly Component[];
    control: Control<Values>;
    values: Values;
    errors: Record<string, string>;
}): ReactNode {
    const { nodes, control, values, errors } = props;
    return nodes
        .filter((node) => evaluate(node.visible, values, true))
        .map((node) => {
            const render = registry[node.type as keyof typeof registry];
            const children = node.children ? <Nodes {...props} nodes={node.children} /> : null;
            return (
                <Grid key={node.id} id={`field-${node.id}`} size={gridSize(node)}>
                    {render ? (
                        render({
                            node,
                            control,
                            values,
                            required: isField(node) && evaluate(node.required, values),
                            disabled: evaluate(node.disabled, values),
                            error: errors[node.id],
                            children,
                        })
                    ) : (
                        <Alert severity="warning">Unknown component type "{node.type}"</Alert>
                    )}
                </Grid>
            );
        });
}
