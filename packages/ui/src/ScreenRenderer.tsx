'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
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
    Step,
    StepLabel,
    Stepper,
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
    type ResolvedScreen,
    type TreeNode,
} from '@portal/engine';
import { ScreenContext, useValues, type LoadedOptions, type Values } from './context.tsx';
import { Computed, Nodes } from './Node.tsx';

type Props = {
    screen: ResolvedScreen;
    /** `/api/<tenant>/<product>` */
    api: string;
    /** `/<tenant>/<product>` */
    base: string;
    /** Rule context ($tenant, $product…). Never sent back. */
    context: Values;
    /** Saved data of the instance. */
    saved: Values;
    /** When `saved` was saved; the server refuses an action on data that changed since. */
    savedAt?: string;
    /** Lookup options loaded with the page, by component id. */
    options?: Readonly<Record<string, LoadedOptions>>;
};

type Answer = {
    next?: string | null;
    /** Values returned by the backend operation, to show in the form. */
    values?: Values;
    fields?: Record<string, string>;
    form?: string[];
    error?: string;
};

/** Saved values; where there are none, the field's default. */
function startValues(inputs: readonly TreeNode[], context: Values, saved: Values): Values {
    const values = { ...saved };
    for (const c of inputs) {
        if (values[c.id] !== undefined) continue;
        if (c.default !== undefined) values[c.id] = compute(c.default, { ...context, ...values });
        else values[c.id] = c.type === 'checkbox' || c.type === 'switch' ? false : null;
    }
    return values;
}

/**
 * Draws any screen from its resolved definition and runs its behaviour: rules, computed values,
 * change effects, lookups, validation and actions. It knows no tenant, product or screen.
 *
 * Typing never re-draws the whole form: each component subscribes only to the fields it reads
 * (Node.tsx), and this component watches nothing.
 */
export function ScreenRenderer({ screen, api, base, context, saved, savedAt, options = {} }: Props) {
    const router = useRouter();
    const inputs = walk(screen).filter(isInput);
    const fixed = { ...context, ...saved };
    const { control, getValues, setValue, setError, clearErrors, reset } = useForm<Values>({
        defaultValues: startValues(inputs, context, saved),
    });
    const [running, setRunning] = useState<string>();
    const [refreshing, startRefresh] = useTransition();
    const [banner, setBanner] = useState<string[]>([]);
    const [confirming, setConfirming] = useState<Action>();
    const busy = !!running || refreshing;

    // The menu's "new" entry can leave the saved work while this screen stays open: start empty.
    const lastSavedAt = useRef(savedAt);
    useEffect(() => {
        if (lastSavedAt.current && !savedAt) reset(startValues(inputs, context, {}));
        lastSavedAt.current = savedAt;
    });

    async function post(path: string, body: object): Promise<{ status: number; body: Answer }> {
        const response = await fetch(`${api}/${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
        });
        return {
            status: response.status,
            body: await response.json().catch(() => ({ error: 'Unexpected response' })),
        };
    }

    const setValues = (values: Values = {}) => {
        for (const [id, value] of Object.entries(values)) setValue(id, value);
    };

    /** Runs a component's change effects in order: set, clear, call (backend). */
    async function changed(node: TreeNode) {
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
                    data: getValues(),
                });
                if (status === 200) setValues(body.values);
                else setBanner([body.error ?? 'Could not load data']);
            }
        }
    }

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
        const data = getValues();
        if (action.kind === 'submit' && action.validate) {
            const result = validateScreen(screen, data, fixed, action.id);
            if (!isValid(result)) return showErrors(result.fields, result.form);
        }
        if (action.confirm && !confirmed) return setConfirming(action);
        if (action.kind === 'reset') {
            // Also clears saved values that are not inputs, such as a calculated result.
            const cleared = Object.fromEntries(Object.keys(saved).map((id) => [id, null]));
            return reset({ ...cleared, ...startValues(inputs, context, {}) });
        }
        setRunning(action.id);
        try {
            const { status, body } = await post('action', {
                screen: screen.id,
                action: action.id,
                savedAt,
                data,
            });
            if (status === 422) return showErrors(body.fields ?? {}, body.form ?? []);
            if (status !== 200) return setBanner([body.error ?? 'Something went wrong']);
            if (body.next && body.next !== screen.id) return router.push(`${base}/${body.next}`);
            // Same screen: show the new values and keep everything else as it is.
            setValues(body.values);
            startRefresh(() => router.refresh());
        } catch {
            setBanner(['Network error, please try again']);
        } finally {
            setRunning(undefined);
        }
    }

    // Top-level sections with `area: "aside"` form the side panel.
    const isAside = (id: string) => screen.nodes.get(id)?.area === 'aside';
    const aside = screen.rootIds.filter(isAside);
    const main = screen.rootIds.filter((id) => !isAside(id));

    return (
        <ScreenContext.Provider
            value={{ api, screen, control, setValue, getValues, fixed, options, changed }}
        >
            <Stack
                spacing={3}
                component="form"
                noValidate
                onSubmit={(e) => e.preventDefault()}
                aria-busy={busy}
            >
                <Box>
                    <Typography variant="h4" component="h1">
                        {screen.title}
                    </Typography>
                    <Typography color="text.secondary">
                        {screen.subtitle} <Typography variant="caption">{screen.code}</Typography>
                    </Typography>
                    {screen.progress && (
                        <Stepper activeStep={screen.progress.current - 1} sx={{ mt: 3 }}>
                            {screen.progress.steps.map((step) => (
                                <Step key={step}>
                                    <StepLabel>{step}</StepLabel>
                                </Step>
                            ))}
                        </Stepper>
                    )}
                </Box>
                {banner.length > 0 && (
                    <Alert severity="error" role="alert">
                        {banner.map((m) => (
                            <div key={m}>{m}</div>
                        ))}
                    </Alert>
                )}
                {inputs
                    .filter((c) => c.value !== undefined)
                    .map((c) => (
                        <Computed key={c.id} node={c} />
                    ))}
                <Box
                    sx={{
                        display: 'grid',
                        gap: 2,
                        alignItems: 'start',
                        gridTemplateColumns: { md: aside.length ? '2fr 1fr' : '1fr' },
                    }}
                >
                    {[main, aside]
                        .filter((ids) => ids.length)
                        .map((ids, i) => (
                            <Grid key={i} container spacing={2}>
                                <Nodes ids={ids} />
                            </Grid>
                        ))}
                </Box>
                <Actions actions={screen.actions} busy={busy} running={running} run={run} />
            </Stack>
            <ConfirmDialog action={confirming} close={() => setConfirming(undefined)} run={run} />
        </ScreenContext.Provider>
    );
}

/** Action buttons; re-drawn only when a field their `visible`/`disabled` rules read changes. */
function Actions({
    actions,
    busy,
    running,
    run,
}: {
    actions: readonly Action[];
    busy: boolean;
    /** Id of the action being run. */
    running?: string;
    run: (action: Action) => void;
}) {
    const values = useValues(fieldsRead(actions.map((a) => [a.visible, a.disabled])));
    return (
        <Box
            sx={{
                display: 'flex',
                gap: 2,
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                pt: 2,
                borderTop: 1,
                borderColor: 'divider',
                '&:empty': { display: 'none' },
            }}
        >
            {actions
                .filter((a) => evaluate(a.visible, values, true))
                .map((a) => (
                    <Button
                        key={a.id}
                        variant={a.variant}
                        size="large"
                        disabled={busy || evaluate(a.disabled, values)}
                        onClick={() => run(a)}
                        sx={{ minWidth: 120, minHeight: 44 }}
                    >
                        {running === a.id ? 'Please wait…' : a.label}
                    </Button>
                ))}
        </Box>
    );
}

/** Asks before an action with `confirm` runs. */
function ConfirmDialog({
    action,
    close,
    run,
}: {
    action?: Action;
    close: () => void;
    run: (action: Action, confirmed: boolean) => void;
}) {
    return (
        <Dialog open={!!action} onClose={close} aria-labelledby="confirm-title">
            <DialogTitle id="confirm-title">{action?.confirm?.title}</DialogTitle>
            <DialogContent>
                <DialogContentText>{action?.confirm?.text}</DialogContentText>
            </DialogContent>
            <DialogActions>
                <Button onClick={close}>Cancel</Button>
                <Button variant="contained" onClick={() => action && run(action, true)} autoFocus>
                    {action?.label}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
