'use client';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useWatch } from 'react-hook-form';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Grid,
    Stack,
    Typography,
} from '@mui/material';
import {
    compute,
    evaluate,
    isInput,
    isValid,
    validateScreen,
    walk,
    type Action,
    type Component,
    type Screen,
} from '@portal/engine';
import { ScreenContext, type ScreenContextValue, type Values } from './context.tsx';
import { gridSize, registry } from './registry.tsx';

export type ScreenRendererProps = {
    screen: Screen;
    /** `/api/<tenant>/<product>` */
    api: string;
    /** `/<tenant>/<product>` */
    base: string;
    /** Rule context ($tenant, $product, $role…). Never sent back. */
    context: Values;
    /** Saved data of the instance. */
    saved: Values;
    instance?: string;
};

type ActionResponse = {
    instance?: string;
    next?: string | null;
    fields?: Record<string, string>;
    form?: string[];
    error?: string;
};

/**
 * Draws any screen from its resolved definition and runs its behaviour: rules, computed values,
 * change effects, lookups, validation and actions. It knows no tenant, product or screen.
 */
export function ScreenRenderer({ screen, api, base, context, saved, instance }: ScreenRendererProps) {
    const router = useRouter();
    const inputs = useMemo(() => walk(screen.components).filter(isInput), [screen]);
    const initial = useMemo(() => {
        const values: Values = { ...saved };
        for (const c of inputs) {
            if (values[c.id] !== undefined) continue;
            if (c.default !== undefined) values[c.id] = compute(c.default, { ...context, ...values });
            else if (c.type === 'checkbox' || c.type === 'switch') values[c.id] = false;
        }
        return values;
    }, [inputs, saved, context]);

    const { control, getValues, setValue, setError, clearErrors, reset, formState } = useForm<Values>({
        defaultValues: initial,
    });
    const typed = useWatch({ control });
    const values = useMemo(() => ({ ...context, ...saved, ...typed }), [context, saved, typed]);
    const [busy, setBusy] = useState<string>();
    const [banner, setBanner] = useState<string[]>([]);
    const [confirming, setConfirming] = useState<Action>();
    const current = useRef(values);
    current.current = values;

    // Computed fields follow their inputs.
    useEffect(() => {
        for (const c of inputs) {
            if (c.value === undefined) continue;
            const next = compute(c.value, values);
            if (next !== values[c.id] && !(next == null && values[c.id] == null)) setValue(c.id, next);
        }
    }, [inputs, values, setValue]);

    const post = useCallback(
        async (
            path: string,
            body: object,
        ): Promise<{ status: number; body: ActionResponse & { values?: Values } }> => {
            const response = await fetch(`${api}/${path}`, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify(body),
            });
            return {
                status: response.status,
                body: await response.json().catch(() => ({ error: 'Unexpected response' })),
            };
        },
        [api],
    );

    /** Runs a component's change effects in order: set, clear, call (backend). */
    const changed = useCallback(
        async (node: Component) => {
            for (const effect of node.on?.change ?? []) {
                const input = { ...current.current, ...getValues() };
                if (!evaluate(effect.when, input, true)) continue;
                if ('set' in effect) setValue(effect.set, compute(effect.to, input));
                else if ('clear' in effect) for (const id of effect.clear) setValue(id, null);
                else {
                    const { status, body } = await post('call', {
                        screen: screen.id,
                        component: node.id,
                        operation: effect.call,
                        instance,
                        data: getValues(),
                    });
                    if (status === 200)
                        for (const [k, v] of Object.entries(body.values ?? {})) setValue(k, v);
                    else setBanner([body.error ?? 'Could not load data']);
                }
            }
        },
        [getValues, setValue, post, screen.id, instance],
    );

    function showErrors(fields: Record<string, string>, form: string[]) {
        setBanner(form);
        const entries = Object.entries(fields);
        for (const [id, message] of entries) setError(id, { message });
        const first = entries[0]?.[0];
        if (first)
            document
                .getElementById(`c-${first}`)
                ?.querySelector<HTMLElement>('input, [role="combobox"]')
                ?.focus();
        else if (form.length) window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /** Validates first, then asks for confirmation (if configured), then runs. */
    async function run(action: Action, confirmed = false) {
        setConfirming(undefined);
        clearErrors();
        setBanner([]);
        if (action.kind === 'reset') {
            if (action.confirm && !confirmed) return setConfirming(action);
            reset(
                Object.fromEntries(
                    inputs.map((c) => [c.id, c.default === undefined ? null : compute(c.default, context)]),
                ),
            );
            return;
        }
        const data = getValues();
        if (action.validate) {
            const result = validateScreen(screen, data, { ...context, ...saved }, action.id);
            if (!isValid(result)) return showErrors(result.fields, result.form);
        }
        if (action.confirm && !confirmed) return setConfirming(action);
        setBusy(action.id);
        try {
            const { status, body } = await post('action', {
                screen: screen.id,
                action: action.id,
                instance,
                data,
            });
            if (status === 422) return showErrors(body.fields ?? {}, body.form ?? []);
            if (status !== 200) return setBanner([body.error ?? 'Something went wrong']);
            const target = body.next ?? screen.id;
            router.push(body.instance ? `${base}/${target}?i=${body.instance}` : `${base}/${target}`);
            if (!body.next) router.refresh();
        } catch {
            setBanner(['Network error, please try again']);
        } finally {
            setBusy(undefined);
        }
    }

    const errors = Object.fromEntries(
        Object.entries(formState.errors).map(([k, v]) => [
            k,
            typeof v?.message === 'string' ? v.message : 'Invalid',
        ]),
    );
    const screenContext: ScreenContextValue = {
        api,
        screenId: screen.id,
        control,
        setValue,
        values,
        changed,
    };
    const actions = screen.actions.filter((a) => evaluate(a.visible, values, true));

    return (
        <ScreenContext.Provider value={screenContext}>
            <Stack
                spacing={3}
                component="form"
                noValidate
                onSubmit={(e) => e.preventDefault()}
                aria-busy={!!busy}
            >
                <Box>
                    <Typography variant="h4" component="h1">
                        {screen.title}
                    </Typography>
                    {screen.code && (
                        <Typography variant="caption" color="text.secondary">
                            {screen.code}
                        </Typography>
                    )}
                </Box>
                {banner.length > 0 && (
                    <Alert severity="error" role="alert">
                        {banner.map((m) => (
                            <div key={m}>{m}</div>
                        ))}
                    </Alert>
                )}
                <Grid container spacing={3}>
                    <Nodes nodes={screen.components} values={values} errors={errors} />
                </Grid>
                <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                    {actions.map((a) => (
                        <Button
                            key={a.id}
                            variant={a.variant}
                            size="large"
                            disabled={!!busy || evaluate(a.disabled, values)}
                            onClick={() => run(a)}
                            sx={{ minWidth: 120, minHeight: 44 }}
                        >
                            {busy === a.id ? 'Please wait…' : a.label}
                        </Button>
                    ))}
                </Box>
            </Stack>
            <Dialog
                open={!!confirming}
                onClose={() => setConfirming(undefined)}
                aria-labelledby="confirm-title"
            >
                <DialogTitle id="confirm-title">{confirming?.confirm?.title}</DialogTitle>
                <DialogContent>
                    <DialogContentText>{confirming?.confirm?.text}</DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setConfirming(undefined)}>Cancel</Button>
                    <Button variant="contained" onClick={() => confirming && run(confirming, true)} autoFocus>
                        {confirming?.label}
                    </Button>
                </DialogActions>
            </Dialog>
        </ScreenContext.Provider>
    );
}

function Nodes({
    nodes,
    values,
    errors,
}: {
    nodes: readonly Component[];
    values: Values;
    errors: Record<string, string>;
}): ReactNode {
    return nodes
        .filter((node) => evaluate(node.visible, values, true))
        .map((node) => {
            const render = registry[node.type as keyof typeof registry];
            return (
                <Grid key={node.id} id={`c-${node.id}`} size={gridSize(node)}>
                    {render ? (
                        render({
                            node,
                            required: isInput(node) && evaluate(node.required, values),
                            disabled: evaluate(node.disabled, values),
                            readOnly: node.value !== undefined,
                            error: errors[node.id],
                            children: node.children ? (
                                <Nodes nodes={node.children} values={values} errors={errors} />
                            ) : null,
                        })
                    ) : (
                        <Alert severity="warning">Unknown component type “{node.type}”</Alert>
                    )}
                </Grid>
            );
        });
}
