'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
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
    startValues,
    validateScreen,
    walk,
    withComputed,
    type Action,
    type ActionAnswer,
    type ActionRequest,
    type CallAnswer,
    type CallRequest,
    type Failure,
    type ResolvedScreen,
    type TreeNode,
    type Values,
} from '@portal/engine';
import { ScreenContext, useValues, type LoadedOptions } from './context.tsx';
import { Computed, Nodes } from './Node.tsx';

type Props = {
    screen: ResolvedScreen;
    /** `/api/<tenant>/<product>` */
    api: string;
    /** `/<tenant>/<product>` */
    base: string;
    /** Rule context ($tenant, $product, $today…). Never sent back. */
    context: Values;
    /** Saved data and results of the instance. */
    saved: Values;
    /** When `saved` was saved; the server refuses an action on data that changed since. */
    savedAt?: string;
    /** Lookup options loaded with the page, by component id. */
    options?: Readonly<Record<string, LoadedOptions>>;
};

/** Messages of an answer that is not 200, at the top of the screen. */
const messages = ({ error, form = [] }: Failure, fallback: string) =>
    form.length ? form : [error ?? fallback];

/**
 * Draws any screen from its resolved definition and runs its behaviour: rules, computed values,
 * change effects, lookups, validation and actions. It knows no tenant, product or screen.
 *
 * Typing never re-draws the whole form: each component subscribes only to the fields it reads
 * (Node.tsx), and this component watches nothing.
 */
export function ScreenRenderer({ screen, api, base, context, saved, savedAt, options = {} }: Props) {
    const router = useRouter();
    const inputs = useMemo(() => walk(screen).filter(isInput), [screen]);
    const computed = useMemo(() => inputs.filter((c) => c.value !== undefined), [inputs]);
    const fixed = { ...context, ...saved };
    const { control, getValues, setValue, setError, clearErrors, reset } = useForm<Values>({
        defaultValues: startValues(screen, saved, context),
    });
    const [running, setRunning] = useState<string>();
    const [refreshing, startRefresh] = useTransition();
    const [banner, setBanner] = useState<string[]>([]);
    const [confirming, setConfirming] = useState<Action>();
    const busy = !!running || refreshing;

    // The menu's "new" entry can leave the saved work while this screen stays open: start empty.
    const lastSavedAt = useRef(savedAt);
    useEffect(() => {
        if (lastSavedAt.current && !savedAt) reset(startValues(screen, {}, context));
        lastSavedAt.current = savedAt;
    });

    /** The form's values now, computed fields included. */
    const current = () => withComputed(screen, getValues(), context);
    /** What the server accepts: the values of this screen's inputs. */
    const inputsOnly = (values: Values) => Object.fromEntries(inputs.map(({ id }) => [id, values[id]]));

    async function post<T>(
        path: string,
        body: object,
    ): Promise<{ ok: true; body: T } | { ok: false; status: number; body: Failure }> {
        const response = await fetch(`${api}/${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
        });
        const answer = await response.json().catch(() => undefined);
        if (response.ok && answer) return { ok: true, body: answer };
        return { ok: false, status: response.status, body: answer ?? { error: 'Unexpected response' } };
    }

    const setValues = (values: Values) => {
        for (const [id, value] of Object.entries(values)) setValue(id, value);
    };

    /** Runs a component's change effects in order: set, clear, call (backend). */
    async function changed(node: TreeNode) {
        for (const effect of node.on?.change ?? []) {
            const values = current();
            const input = { ...values, ...context };
            if (!evaluate(effect.when, input, true)) continue;
            if ('set' in effect) setValue(effect.set, compute(effect.to, input));
            else if ('clear' in effect) for (const id of effect.clear) setValue(id, null);
            else {
                const request: CallRequest = {
                    screen: screen.id,
                    component: node.id,
                    operation: effect.call,
                    data: inputsOnly(values),
                };
                try {
                    const answer = await post<CallAnswer>('call', request);
                    if (answer.ok) setValues(answer.body.values);
                    else setBanner(messages(answer.body, 'Could not load data'));
                } catch {
                    setBanner(['Network error, please try again']);
                }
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
        const values = current();
        if (action.kind === 'submit' && action.validate) {
            const result = validateScreen(screen, values, context, action.id);
            if (!isValid(result)) return showErrors(result.fields, result.form);
        }
        if (action.confirm && !confirmed) return setConfirming(action);
        if (action.kind === 'reset') {
            // Also clears saved values that are not inputs, such as a calculated result.
            const cleared = Object.fromEntries(Object.keys(saved).map((id) => [id, null]));
            return reset({ ...cleared, ...startValues(screen, {}, context) });
        }
        setRunning(action.id);
        try {
            const request: ActionRequest = {
                screen: screen.id,
                action: action.id,
                savedAt,
                data: inputsOnly(values),
            };
            const answer = await post<ActionAnswer>('action', request);
            if (!answer.ok && answer.status === 422)
                return showErrors(answer.body.fields ?? {}, answer.body.form ?? []);
            if (!answer.ok) return setBanner(messages(answer.body, 'Something went wrong'));
            const { body } = answer;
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
            value={{ api, screen, control, setValue, getValues, context, fixed, options, changed }}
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
                {computed.length > 0 && <Computed nodes={computed} />}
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
