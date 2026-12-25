'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import {
    compute,
    evaluate,
    fieldsRead,
    inputsToSend,
    isFilled,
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
import type { LoadedOptions } from './ScreenContext.tsx';
import { actionTimeout, request, requestTimeout } from './portalClient.ts';

type CallEffect = Extract<Effect, { call: string }>;

export type ScreenProps = {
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
 * The running form of a screen: its values, change effects, `call`s, messages and actions. Draws nothing;
 * ScreenRenderer.tsx draws what this returns.
 *
 *   changed   a user changed a field → clear its messages → run its effects (set, clear, call)
 *   run       a button was pressed → wait for calls → validate → confirm → post → next screen or new values
 *
 * One thing at a time: an action waits for running `call` effects, and the form is locked from then
 * until the answer (or the next screen) is shown.
 */
export function useScreenForm({ screen, api, base, context, work, options = noOptions }: ScreenProps) {
    const router = useRouter();
    const inputs = useMemo(() => walk(screen).filter(isInput), [screen]);
    // The work as the page sent it, until an action on this screen answers with a newer one.
    const [latestWork, setLatestWork] = useState({ page: work, work });
    if (latestWork.page !== work) setLatestWork({ page: work, work });
    const { saved, savedAt } = latestWork.work;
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
    /** Fields whose value the user entered here, so not an effect or the saved work. */
    const typed = useRef(new Set<string>());
    /** Running `call` effects by component; `done` is false when one failed. */
    const calls = useRef(new Map<string, { controller: AbortController; done: Promise<boolean> }>());
    /** False once the user left, or clicked a link to leave: later answers are ignored. */
    const open = useRef(true);
    /** True while `run` works. `busy` says the same, but only after the next draw. */
    const acting = useRef(false);
    const focusOn = useRef<string>(undefined);

    const stopCalls = () => {
        for (const { controller } of calls.current.values()) controller.abort();
        calls.current.clear();
    };

    useEffect(() => {
        open.current = true;
        if (restored) startMove(() => router.refresh());
        restored = false;
        const runningCalls = calls.current;
        const leaving = (e: MouseEvent) => {
            const link = e.target instanceof Element && e.target.closest<HTMLAnchorElement>('a[href]');
            // A link to this same page does not leave it.
            const leaves = link && link.pathname !== window.location.pathname;
            if (leaves && !e.ctrlKey && !e.metaKey && !e.shiftKey) open.current = false;
        };
        document.addEventListener('click', leaving);
        return () => {
            document.removeEventListener('click', leaving);
            open.current = false;
            for (const { controller } of runningCalls.values()) controller.abort();
        };
    }, [router]);

    // The server saved, or the menu's "new" entry left the saved work: show what the server has now.
    const shownSavedAt = useRef(savedAt);
    useEffect(() => {
        if (shownSavedAt.current === savedAt) return;
        shownSavedAt.current = savedAt;
        stopCalls();
        typed.current.clear();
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
        clearShown([id, ...reading.map((c) => c.id), ...crossField.flatMap((v) => v.field ?? [])]);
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
        typed.current.delete(id);
        setValue(id, value ?? null);
        clearMessages(id);
        for (const effect of node?.on?.change ?? [])
            if ('clear' in effect && evaluate(effect.when, { ...current(), ...context }, true))
                for (const result of effect.clear) if (!screen.nodes.has(result)) setValue(result, null);
    }

    /** False once a newer change of the component replaced its effects, or the user left. */
    const isLatest = (node: TreeNode, controller: AbortController) =>
        open.current && calls.current.get(node.id)?.controller === controller;

    /**
     * Runs a `call` effect. Its answer never replaces a value that changed after it was asked for, and an
     * empty answer (e.g. unknown postcode) never removes what the user typed.
     */
    async function call(node: TreeNode, effect: CallEffect, at: number, controller: AbortController) {
        setCalling((ids) => [...ids, node.id]);
        try {
            const body: CallRequest = {
                screen: screen.id,
                component: node.id,
                operation: effect.call,
                // With `sends`, also what the server needs to check that the effect applies.
                data: toSend(
                    current(),
                    effect.sends && [...effect.sends, node.id, ...fieldsRead(effect.when)],
                ),
            };
            const answer = await request<CallAnswer>(`${api}/call`, controller, requestTimeout, body);
            if (!isLatest(node, controller)) return true;
            if (!answer.ok) {
                setError(node.id, { message: messages(answer.body, 'Could not load data').join(' ') });
                return false;
            }
            const { locked } = settle(screen, getValues(), start, context);
            for (const [id, value] of Object.entries(answer.body.values)) {
                const newer = (changedAt.current.get(id) ?? 0) > at;
                const removesTyped = !isFilled(value) && typed.current.has(id);
                if (!locked.has(id) && !newer && !removesTyped) fill(id, value, at);
            }
            return true;
        } catch {
            if (!isLatest(node, controller)) return true;
            setError(node.id, { message: 'Could not load data, please try again' });
            return false;
        } finally {
            setCalling((ids) => ids.toSpliced(ids.indexOf(node.id), 1));
        }
    }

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
        typed.current.add(node.id);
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

    /** One action at a time, also for clicks so close together that the button is not disabled yet. */
    async function run(action: BrowserAction, confirmed = false) {
        if (acting.current) return;
        acting.current = true;
        await perform(action, confirmed).finally(() => (acting.current = false));
    }

    /** Validates first, then asks for confirmation (if configured), then runs. */
    async function perform(action: BrowserAction, confirmed: boolean) {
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
        const controller = new AbortController();
        try {
            const body: ActionRequest = {
                screen: screen.id,
                action: action.id,
                savedAt,
                data: toSend(values),
            };
            const answer = await request<ActionAnswer>(`${api}/action`, controller, actionTimeout, body);
            // The user left while it ran: stay where they are.
            if (!open.current) return;
            if (!answer.ok && answer.status === 422)
                return showErrors(answer.body.fields ?? {}, answer.body.form ?? []);
            if (!answer.ok) return setBanner(messages(answer.body, 'Something went wrong'));
            const { next, work: savedWork, values: returned } = answer.body;
            // Locked until the next screen is there.
            if (next && next !== screen.id) return startMove(() => router.push(`${base}/${next}`));
            // Same screen: show the work as the server saved it.
            if (savedWork) {
                stopCalls();
                shownSavedAt.current = savedWork.savedAt;
                setLatestWork({ page: work, work: savedWork });
                return reset(startValues(screen, savedWork.saved, context));
            }
            // The screen has no work any more, so the server decides what to show.
            for (const [id, value] of Object.entries(returned ?? {})) setValue(id, value);
            startMove(() => router.refresh());
        } catch {
            if (!open.current) return;
            // The server may still have done it, so the user looks before trying again.
            const late = 'This is taking too long. Reload the page to see whether it was saved.';
            setBanner([controller.signal.aborted ? late : 'Network error, please try again']);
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
    /** What the components get (context.tsx). */
    const forComponents = useMemo(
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

    return {
        forComponents,
        hidden,
        calling,
        banner,
        /** An action runs, or the next screen is loading: the form is locked. */
        busy,
        /** Id of the action being run. */
        running,
        /** The action that waits for the user's confirmation. */
        confirming,
        cancelConfirm: () => setConfirming(undefined),
        run,
    };
}
