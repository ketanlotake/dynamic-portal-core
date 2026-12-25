'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react';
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
    inputsToSend,
    isInput,
    isValid,
    settle,
    startValues,
    toType,
    validateScreen,
    walk,
    type ActionAnswer,
    type ActionRequest,
    type BrowserAction,
    type BrowserScreen,
    type CallAnswer,
    type CallRequest,
    type Effect,
    type Failure,
    type InputType,
    type ShownWork,
    type TreeNode,
    type Values,
} from '@portal/engine';
import { CallingContext, HiddenContext, ScreenContext, useValues, type LoadedOptions } from './context.tsx';
import { patience } from './inputs.tsx';
import { Nodes, Settle } from './Node.tsx';

type CallEffect = Extract<Effect, { call: string }>;

type Props = {
    screen: BrowserScreen;
    /** `/api/<tenant>/<product>` */
    api: string;
    /** `/<tenant>/<product>` */
    base: string;
    /** Rule context ($tenant, $product, $today…). Never sent back. */
    context: Values;
    /** The saved work; the server refuses an action on data that changed since `savedAt`. */
    work: ShownWork;
    /** Lookup options loaded with the page, by component id. */
    options?: Readonly<Record<string, LoadedOptions>>;
};

/** Messages of an answer that is not 200, at the top of the screen. */
const messages = ({ error, form = [] }: Failure, fallback: string) =>
    form.length ? form : [error ?? fallback];

const noOptions = {};

/** The browser's Back and Forward show a remembered page, which may be older than the last save. */
let restored = false;
if (typeof window !== 'undefined') window.addEventListener('popstate', () => (restored = true));

/**
 * Draws any screen from its resolved definition and runs its behaviour: rules, computed values,
 * change effects, lookups, validation and actions. It knows no tenant, product or screen.
 *
 * Typing never re-draws the whole form: each component subscribes only to the fields it reads
 * (Node.tsx), and this component watches nothing. Its own state (busy, messages, dialog) re-draws no
 * component either, because the context keeps the same value.
 *
 * One thing at a time: an action waits for running `call` effects, and the form is locked from then
 * until the answer (or the next screen) is shown.
 */
export function ScreenRenderer({ screen, api, base, context, work, options = noOptions }: Props) {
    const router = useRouter();
    const inputs = useMemo(() => walk(screen).filter(isInput), [screen]);
    const ruled = useMemo(() => walk(screen).filter((c) => isInput(c) || c.visible !== undefined), [screen]);
    // The work as the page sent it, until an action on this screen answers with a newer one.
    const [shown, setShown] = useState({ page: work, work });
    if (shown.page !== work) setShown({ page: work, work });
    const { saved, savedAt } = shown.work;
    const fixed = useMemo(() => ({ ...context, ...saved }), [context, saved]);
    const start = useMemo(() => startValues(screen, saved, context), [screen, saved, context]);
    const { control, getValues, getFieldState, setValue, setError, clearErrors, reset } = useForm<Values>({
        defaultValues: start,
    });
    const [hidden, setHidden] = useState(() => settle(screen, start, start, context).hidden);
    const [running, setRunning] = useState<string>();
    const [moving, startMove] = useTransition();
    const [calling, setCalling] = useState<string[]>([]);
    const [banner, setBanner] = useState<string[]>([]);
    const [confirming, setConfirming] = useState<BrowserAction>();
    const busy = !!running || moving;

    /** Counts changes, to know which of two is newer. */
    const count = useRef(0);
    /** When each field last changed. */
    const changedAt = useRef(new Map<string, number>());
    /** Running `call` effects by component; `done` is false when one failed. */
    const calls = useRef(new Map<string, { controller: AbortController; done: Promise<boolean> }>());
    /** False once the user left, or clicked a link to leave: later answers are ignored. */
    const open = useRef(true);
    const focusOn = useRef<string>(undefined);

    const stopCalls = () => {
        for (const { controller } of calls.current.values()) controller.abort();
        calls.current.clear();
    };

    useEffect(() => {
        open.current = true;
        if (restored) startMove(() => router.refresh());
        restored = false;
        const running = calls.current;
        const leaving = (e: MouseEvent) => {
            const link = e.target instanceof Element && e.target.closest('a[href]');
            if (link && !e.ctrlKey && !e.metaKey && !e.shiftKey) open.current = false;
        };
        document.addEventListener('click', leaving);
        return () => {
            document.removeEventListener('click', leaving);
            open.current = false;
            for (const { controller } of running.values()) controller.abort();
        };
    }, [router]);

    // The server saved, or the menu's "new" entry left the saved work: show what the server has now.
    const shownAt = useRef(savedAt);
    useEffect(() => {
        if (shownAt.current === savedAt) return;
        shownAt.current = savedAt;
        stopCalls();
        reset(start);
    });

    // Once the form is unlocked, because a locked form cannot take the focus.
    useEffect(() => {
        if (busy || !focusOn.current) return;
        document
            .getElementById(`c-${focusOn.current}`)
            ?.querySelector<HTMLElement>('input, [role="combobox"]')
            ?.focus();
        focusOn.current = undefined;
    });

    /** The screen's values now: hidden ones empty, computed fields included. */
    const current = () => settle(screen, getValues(), start, context).values;
    /** What a request sends: this screen's inputs, or only those `ids` depend on. */
    const toSend = (values: Values, ids?: readonly string[]) =>
        Object.fromEntries(inputsToSend(screen, ids).map((id) => [id, values[id]]));

    async function post<T>(
        path: string,
        body: object,
        signal?: AbortSignal,
    ): Promise<{ ok: true; body: T } | { ok: false; status: number; body: Failure }> {
        const response = await fetch(`${api}/${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
            signal,
        });
        const answer = await response.json().catch(() => undefined);
        if (response.ok && answer) return { ok: true, body: answer };
        return { ok: false, status: response.status, body: answer ?? { error: 'Unexpected response' } };
    }

    /** A message goes when its field, or a field its check reads, changes. */
    function clearMessages(id: string) {
        const reading = inputs.filter((c) =>
            fieldsRead(
                c.required,
                c.disabled,
                c.validations?.map((v) => v.rule),
            ).includes(id),
        );
        const crossField = screen.validations.filter((v) => fieldsRead(v.rule).includes(id));
        const shown = [id, ...reading.map((c) => c.id), ...crossField.flatMap((v) => v.field ?? [])];
        clearShown(shown);
    }
    /** Clearing re-draws every field, so only when there is something to clear. */
    function clearShown(ids: string[]) {
        const wrong = ids.filter((id) => getFieldState(id).error);
        if (wrong.length) clearErrors(wrong);
    }

    function fill(id: string, value: unknown, at = ++count.current) {
        const node = screen.nodes.get(id);
        if (node?.value !== undefined || (getValues(id) ?? null) === (value ?? null)) return;
        changedAt.current.set(id, at);
        setValue(id, value ?? null);
        clearMessages(id);
        for (const effect of node?.on?.change ?? [])
            if ('clear' in effect && evaluate(effect.when, { ...current(), ...context }, true))
                for (const result of effect.clear) if (!screen.nodes.has(result)) setValue(result, null);
    }

    /** Runs a `call` effect. Its answer never replaces a value that changed after it was asked for. */
    async function call(node: TreeNode, effect: CallEffect, at: number, controller: AbortController) {
        const timer = setTimeout(() => controller.abort(), patience);
        setCalling((ids) => [...ids, node.id]);
        try {
            const request: CallRequest = {
                screen: screen.id,
                component: node.id,
                operation: effect.call,
                data: toSend(current(), effect.sends),
            };
            const answer = await post<CallAnswer>('call', request, controller.signal);
            if (!isLatest(node, controller)) return true;
            if (!answer.ok) {
                setError(node.id, { message: messages(answer.body, 'Could not load data').join(' ') });
                return false;
            }
            const { locked } = settle(screen, getValues(), start, context);
            for (const [id, value] of Object.entries(answer.body.values))
                if (!locked.has(id) && (changedAt.current.get(id) ?? 0) <= at) fill(id, value, at);
            return true;
        } catch {
            if (!isLatest(node, controller)) return true;
            setError(node.id, { message: 'Could not load data, please try again' });
            return false;
        } finally {
            clearTimeout(timer);
            setCalling((ids) => ids.toSpliced(ids.indexOf(node.id), 1));
        }
    }
    const isLatest = (node: TreeNode, controller: AbortController) =>
        open.current && calls.current.get(node.id)?.controller === controller;

    /** Runs a component's change effects in order: set, clear, call (backend). */
    async function runEffects(node: TreeNode, at: number, controller: AbortController) {
        let ok = true;
        for (const effect of node.on?.change ?? []) {
            const input = { ...current(), ...context };
            if (!evaluate(effect.when, input, true)) continue;
            if ('set' in effect) {
                const target = screen.nodes.get(effect.set);
                fill(effect.set, toType(target?.type as InputType, compute(effect.to, input)), at);
            } else if ('clear' in effect) for (const id of effect.clear) fill(id, null, at);
            else {
                ok = (await call(node, effect, at, controller)) && ok;
                if (!isLatest(node, controller)) return true;
            }
        }
        return ok;
    }

    /** After a user changed a component: its effects start again, whatever they were doing. */
    function changed(node: TreeNode) {
        const at = ++count.current;
        changedAt.current.set(node.id, at);
        clearMessages(node.id);
        calls.current.get(node.id)?.controller.abort();
        calls.current.delete(node.id);
        const controller = new AbortController();
        if (!node.on?.change?.some((e) => 'call' in e)) return void runEffects(node, at, controller);
        const entry = { controller, done: Promise.resolve(true) };
        calls.current.set(node.id, entry);
        entry.done = runEffects(node, at, controller).finally(() => {
            if (calls.current.get(node.id) === entry) calls.current.delete(node.id);
        });
    }

    function showErrors(fields: Record<string, string>, form: string[]) {
        setBanner([...form]);
        const entries = Object.entries(fields);
        for (const [id, message] of entries) setError(id, { message });
        focusOn.current = entries[0]?.[0];
        if (!entries.length && form.length) window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /** Validates first, then asks for confirmation (if configured), then runs. */
    async function run(action: BrowserAction, confirmed = false) {
        open.current = true;
        setConfirming(undefined);
        clearShown([...screen.nodes.keys()]);
        setBanner([]);
        if (action.kind === 'submit' && calls.current.size) {
            setRunning(action.id);
            const done = await Promise.all([...calls.current.values()].map((c) => c.done));
            setRunning(undefined);
            if (!open.current) return;
            // The message is at the field whose effect failed.
            if (done.includes(false)) return;
        }
        const values = current();
        if (action.kind === 'submit' && action.validate) {
            const result = validateScreen(screen, values, context, action.id);
            if (!isValid(result)) return showErrors(result.fields, result.form);
        }
        if (action.confirm && !confirmed) return setConfirming(action);
        if (action.kind === 'reset') {
            stopCalls();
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
                data: toSend(values),
            };
            const answer = await post<ActionAnswer>('action', request);
            // The user left while it ran: stay where they are.
            if (!open.current) return;
            if (!answer.ok && answer.status === 422)
                return showErrors(answer.body.fields ?? {}, answer.body.form ?? []);
            if (!answer.ok) return setBanner(messages(answer.body, 'Something went wrong'));
            const { body } = answer;
            // Locked until the next screen is there.
            if (body.next && body.next !== screen.id)
                return startMove(() => router.push(`${base}/${body.next}`));
            // Same screen: show the work as the server saved it.
            if (body.work) {
                stopCalls();
                shownAt.current = body.work.savedAt;
                setShown({ page: work, work: body.work });
                return reset(startValues(screen, body.work.saved, context));
            }
            // The screen has no work any more, so the server decides what to show.
            for (const [id, value] of Object.entries(body.values ?? {})) setValue(id, value);
            startMove(() => router.refresh());
        } catch {
            if (open.current) setBanner(['Network error, please try again']);
        } finally {
            setRunning(undefined);
        }
    }

    // Components call the newest functions through this, so the context value need not change with them.
    const latest = useRef({ changed, fill, clearMessages });
    // Before the effects of the components, which may call them.
    useLayoutEffect(() => {
        latest.current = { changed, fill, clearMessages };
    });
    const value = useMemo(
        () => ({
            api,
            screen,
            control,
            setValue,
            getValues,
            start,
            setHidden,
            context,
            fixed,
            options,
            changed: (node: TreeNode) => latest.current.changed(node),
            fill: (id: string, to: unknown) => latest.current.fill(id, to),
            clearMessages: (id: string) => latest.current.clearMessages(id),
        }),
        [api, screen, control, setValue, getValues, start, context, fixed, options],
    );

    // Top-level sections with `area: "aside"` form the side panel.
    const isAside = (id: string) => screen.nodes.get(id)?.area === 'aside';
    const aside = screen.rootIds.filter(isAside);
    const main = screen.rootIds.filter((id) => !isAside(id));

    return (
        <ScreenContext value={value}>
            <HiddenContext value={hidden}>
                <CallingContext value={calling}>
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
                        {ruled.length > 0 && <Settle nodes={ruled} />}
                        <Box
                            inert={busy}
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
                </CallingContext>
            </HiddenContext>
        </ScreenContext>
    );
}

/** Action buttons; re-drawn only when a field their `visible`/`disabled` rules read changes. */
function Actions({
    actions,
    busy,
    running,
    run,
}: {
    actions: readonly BrowserAction[];
    busy: boolean;
    /** Id of the action being run. */
    running?: string;
    run: (action: BrowserAction) => void;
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
    action?: BrowserAction;
    close: () => void;
    run: (action: BrowserAction, confirmed: boolean) => void;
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
