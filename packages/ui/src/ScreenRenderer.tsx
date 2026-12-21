'use client';
import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, useFormState } from 'react-hook-form';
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
    fieldsRead,
    isInput,
    isValid,
    validateScreen,
    walk,
    type Action,
    type Component,
    type Progress,
    type Screen,
} from '@portal/engine';
import { ScreenContext, useScreen, useValues, type ScreenContextValue, type Values } from './context.tsx';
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
 *
 * Typing never re-draws the whole form: each component subscribes only to the fields its rules,
 * expressions and texts read (fieldsRead), and the form itself watches nothing.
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

    const { control, getValues, setValue, setError, clearErrors, reset } = useForm<Values>({
        defaultValues: initial,
    });
    const fixed = useMemo(() => ({ ...context, ...saved }), [context, saved]);
    const computed = useMemo(() => inputs.filter((c) => c.value !== undefined), [inputs]);
    const [busy, setBusy] = useState<string>();
    const [banner, setBanner] = useState<string[]>([]);
    const [confirming, setConfirming] = useState<Action>();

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
                const input = { ...fixed, ...getValues() };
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
        [fixed, getValues, setValue, post, screen.id, instance],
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

    const screenContext: ScreenContextValue = useMemo(
        () => ({ api, screenId: screen.id, control, setValue, getValues, fixed, changed }),
        [api, screen.id, control, setValue, getValues, fixed, changed],
    );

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
                    {screen.progress && <Steps progress={screen.progress} />}
                </Box>
                {banner.length > 0 && (
                    <Alert severity="error" role="alert">
                        {banner.map((m) => (
                            <div key={m}>{m}</div>
                        ))}
                    </Alert>
                )}
                {computed.map((c) => (
                    <Computed key={c.id} node={c} />
                ))}
                <Body components={screen.components} />
                <Actions actions={screen.actions} busy={busy} run={run} />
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

/** Keeps one computed (`value`) field equal to its expression. Draws nothing. */
function Computed({ node }: { node: Component }) {
    const { setValue, getValues } = useScreen();
    const reads = useMemo(() => fieldsRead(node.value), [node]);
    const values = useValues(reads);
    useEffect(() => {
        const next = compute(node.value, values);
        const now = getValues(node.id);
        if (next !== now && !(next == null && now == null)) setValue(node.id, next);
    }, [node, values, getValues, setValue]);
    return null;
}

/** Action buttons; re-drawn only when a field their `visible`/`disabled` rules read changes. */
function Actions({
    actions,
    busy,
    run,
}: {
    actions: readonly Action[];
    busy?: string;
    run: (action: Action) => void;
}) {
    const reads = useMemo(() => fieldsRead(actions.map((a) => [a.visible, a.disabled])), [actions]);
    const values = useValues(reads);
    return (
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {actions
                .filter((a) => evaluate(a.visible, values, true))
                .map((a) => (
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
    );
}

/** Numbered steps joined by lines; done steps show a tick. Display only. */
function Steps({ progress: { steps, current } }: { progress: Progress }) {
    return (
        <Box
            component="ol"
            aria-label="Progress"
            sx={{ listStyle: 'none', p: 0, m: 0, mt: 2, display: 'flex', alignItems: 'center', gap: 2 }}
        >
            {steps.map((step, i) => {
                const done = i + 1 < current;
                const now = i + 1 === current;
                return (
                    <Box
                        component="li"
                        key={step}
                        aria-current={now ? 'step' : undefined}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 1.25,
                            minWidth: 0,
                            flex: i < steps.length - 1 ? 1 : '0 1 auto',
                        }}
                    >
                        <Box
                            component="span"
                            aria-hidden="true"
                            sx={{
                                display: 'grid',
                                placeItems: 'center',
                                width: 32,
                                height: 32,
                                flexShrink: 0,
                                borderRadius: '50%',
                                fontWeight: 600,
                                bgcolor: done || now ? 'primary.main' : 'action.disabledBackground',
                                color: done || now ? 'primary.contrastText' : 'text.secondary',
                            }}
                        >
                            {done ? '✓' : i + 1}
                        </Box>
                        <Typography
                            component="span"
                            sx={{
                                fontSize: { xs: 11, sm: 14 },
                                color: now ? 'primary.main' : 'text.secondary',
                                fontWeight: now ? 650 : 400,
                            }}
                        >
                            {step}
                        </Typography>
                        {i < steps.length - 1 && (
                            <Box
                                aria-hidden="true"
                                sx={{
                                    height: '1px',
                                    flex: 1,
                                    minWidth: 4,
                                    bgcolor: done ? 'primary.main' : 'divider',
                                }}
                            />
                        )}
                    </Box>
                );
            })}
        </Box>
    );
}

/** Top-level sections with `area: "aside"` form a side panel on the right (2 : 1); phones stack it below. */
function Body({ components }: { components: readonly Component[] }) {
    const aside = components.filter((c) => c.area === 'aside');
    const main = components.filter((c) => c.area !== 'aside');
    const column = (nodes: readonly Component[]) => (
        <Grid container spacing={3} sx={{ alignContent: 'start' }}>
            <Nodes nodes={nodes} />
        </Grid>
    );
    if (!aside.length) return column(main);
    return (
        <Box
            sx={{
                display: 'grid',
                gap: 3,
                alignItems: 'start',
                gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,2fr) minmax(0,1fr)' },
            }}
        >
            {column(main)}
            {column(aside)}
        </Box>
    );
}

function Nodes({ nodes }: { nodes: readonly Component[] }) {
    return nodes.map((node) => <Node key={node.id} node={node} />);
}

/** What one component reads, besides its own input (which its Controller watches). */
function readsOf(node: Component): string[] {
    // Children, effects, validations and the starting default are not drawn from live values.
    const own = { ...node, children: undefined, on: undefined, validations: undefined, default: undefined };
    const reads = fieldsRead(own);
    if (node.keepLabel) reads.push(node.id, `${node.id}Label`);
    return reads;
}

/**
 * One component. Memoised on its definition, so it re-draws only when a field it reads or its
 * own error changes, never because a sibling changed.
 */
const Node = memo(function Node({ node }: { node: Component }) {
    const { control } = useScreen();
    const reads = useMemo(() => readsOf(node), [node]);
    const values = useValues(reads);
    const { errors } = useFormState({ control, name: node.id });
    const message = errors[node.id]?.message;
    if (!evaluate(node.visible, values, true)) return null;
    const render = registry[node.type as keyof typeof registry];
    return (
        <Grid id={`c-${node.id}`} size={gridSize(node)}>
            {render ? (
                render({
                    node,
                    values,
                    required: isInput(node) && evaluate(node.required, values),
                    disabled: evaluate(node.disabled, values),
                    readOnly: node.value !== undefined,
                    error: errors[node.id] ? (typeof message === 'string' ? message : 'Invalid') : undefined,
                    children: node.children ? <Nodes nodes={node.children} /> : null,
                })
            ) : (
                <Alert severity="warning">Unknown component type “{node.type}”</Alert>
            )}
        </Grid>
    );
});
