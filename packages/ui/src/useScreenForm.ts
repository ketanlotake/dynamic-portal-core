'use client';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import {
    evaluateExpression,
    evaluateRule,
    referencedFields,
    listInputsToSend,
    isFilled,
    isInput,
    isValid,
    applyInputStates,
    getInitialValues,
    convertToInputType,
    validateScreen,
    listComponents,
    type ActionResponse,
    type ActionRequest,
    type BrowserAction,
    type BrowserScreen,
    type CallResponse,
    type CallRequest,
    type Effect,
    type ErrorResponse,
    type InputType,
    type SavedWork,
    type ComponentNode,
    type Values,
} from '@portal/engine';
import type { LoadedOptions } from './ScreenContext.tsx';
import { actionTimeoutMs, sendPortalRequest, requestTimeoutMs } from './portalClient.ts';

type CallEffect = Extract<Effect, { call: string }>;

export type ScreenRendererProps = {
    screen: BrowserScreen;
    /** `/api/<tenant>/<product>` */
    apiPath: string;
    /** `/<tenant>/<product>` */
    basePath: string;
    /** Rule context ($tenant, $product, $today…). Never sent back. */
    context: Values;
    /** The saved work; the server refuses an action on data that changed since `savedAt`. */
    work: SavedWork;
    /** Lookup options loaded with the page, by component id. */
    options?: Readonly<Record<string, LoadedOptions>>;
};

/** Messages of an answer that is not 200, at the top of the screen. */
const errorMessages = ({ error, form = [] }: ErrorResponse, fallback: string) =>
    form.length ? form : [error ?? fallback];

const noOptions = {};

/** The browser's Back and Forward show a remembered page, which may be older than the last save. */
let openedFromHistory = false;
if (typeof window !== 'undefined') window.addEventListener('popstate', () => (openedFromHistory = true));

/**
 * The running form of a screen: its values, change effects, `call`s, messages and actions. Draws nothing;
 * ScreenRenderer.tsx draws what this returns.
 *
 *   handleChange   a user changed a field → clear its messages → run its effects (set, clear, call)
 *   runAction      a button was pressed → wait for calls → validate → confirm → post → next screen or new values
 *
 * One thing at a time: an action waits for running `call` effects, and the form is locked from then
 * until the answer (or the next screen) is shown.
 */
export function useScreenForm({
    screen,
    apiPath,
    basePath,
    context,
    work,
    options = noOptions,
}: ScreenRendererProps) {
    const router = useRouter();
    const inputs = useMemo(() => listComponents(screen).filter(isInput), [screen]);
    // The work as the page sent it, until an action on this screen answers with a newer one.
    const [latestWork, setLatestWork] = useState({ page: work, work });
    if (latestWork.page !== work) setLatestWork({ page: work, work });
    const { saved, savedAt } = latestWork.work;
    const fixedValues = useMemo(() => ({ ...context, ...saved }), [context, saved]);
    const initialValues = useMemo(() => getInitialValues(screen, saved, context), [screen, saved, context]);
    const { control, getValues, getFieldState, setValue, setError, clearErrors, reset } = useForm<Values>({
        defaultValues: initialValues,
    });
    const [hidden, setHidden] = useState(
        () => applyInputStates(screen, initialValues, initialValues, context).hidden,
    );
    const [runningActionId, setRunningActionId] = useState<string>();
    const [isNavigating, startNavigation] = useTransition();
    const [loadingComponentIds, setLoadingComponentIds] = useState<string[]>([]);
    const [formMessages, setFormMessages] = useState<string[]>([]);
    const [actionToConfirm, setActionToConfirm] = useState<BrowserAction>();
    const isBusy = !!runningActionId || isNavigating;

    /** Counts changes, to know which of two is newer. */
    const changeCount = useRef(0);
    /** When each field last changed. */
    const changedAt = useRef(new Map<string, number>());
    /** Fields whose value the user entered here, so not an effect or the saved work. */
    const enteredByUser = useRef(new Set<string>());
    /** Running `call` effects by component; `done` is false when one failed. */
    const runningCalls = useRef(new Map<string, { controller: AbortController; done: Promise<boolean> }>());
    /** False once the user left, or clicked a link to leave: later answers are ignored. */
    const isOpen = useRef(true);
    /** True while `runAction` works. `isBusy` says the same, but only after the next draw. */
    const isActing = useRef(false);
    const fieldToFocus = useRef<string>(undefined);

    const stopCalls = () => {
        for (const { controller } of runningCalls.current.values()) controller.abort();
        runningCalls.current.clear();
    };

    useEffect(() => {
        isOpen.current = true;
        if (openedFromHistory) startNavigation(() => router.refresh());
        openedFromHistory = false;
        const callsAtStart = runningCalls.current;
        const handleLinkClick = (e: MouseEvent) => {
            const link = e.target instanceof Element && e.target.closest<HTMLAnchorElement>('a[href]');
            // A link to this same page does not leave it.
            const leaves = link && link.pathname !== window.location.pathname;
            if (leaves && !e.ctrlKey && !e.metaKey && !e.shiftKey) isOpen.current = false;
        };
        document.addEventListener('click', handleLinkClick);
        return () => {
            document.removeEventListener('click', handleLinkClick);
            isOpen.current = false;
            for (const { controller } of callsAtStart.values()) controller.abort();
        };
    }, [router]);

    // The server saved, or the menu's "new" entry left the saved work: show what the server has now.
    const shownSavedAt = useRef(savedAt);
    useEffect(() => {
        if (shownSavedAt.current === savedAt) return;
        shownSavedAt.current = savedAt;
        stopCalls();
        enteredByUser.current.clear();
        reset(initialValues);
    });

    // Once the form is unlocked, because a locked form cannot take the focus.
    useEffect(() => {
        if (isBusy || !fieldToFocus.current) return;
        document
            .getElementById(`c-${fieldToFocus.current}`)
            ?.querySelector<HTMLElement>('input, [role="combobox"]')
            ?.focus();
        fieldToFocus.current = undefined;
    });

    /** The screen's values now: hidden ones empty, computed fields included. */
    const getCurrentValues = () => applyInputStates(screen, getValues(), initialValues, context).values;
    /** What a request sends: this screen's inputs, or only those `ids` depend on. */
    const pickValuesToSend = (values: Values, ids?: readonly string[]) =>
        Object.fromEntries(listInputsToSend(screen, ids).map((id) => [id, values[id]]));

    /** A message goes when its field, or a field its check reads, changes. */
    function clearMessages(id: string) {
        const reading = inputs.filter((c) =>
            referencedFields(
                c.required,
                c.disabled,
                c.validations?.map((v) => v.rule),
            ).includes(id),
        );
        const crossField = screen.validations.filter((v) => referencedFields(v.rule).includes(id));
        clearFieldErrors([id, ...reading.map((c) => c.id), ...crossField.flatMap((v) => v.field ?? [])]);
    }

    /** Clearing re-draws every field, so only when there is something to clear. */
    function clearFieldErrors(ids: string[]) {
        const fieldsWithErrors = ids.filter((id) => getFieldState(id).error);
        if (fieldsWithErrors.length) clearErrors(fieldsWithErrors);
    }

    function fillField(id: string, value: unknown, at = ++changeCount.current) {
        const node = screen.nodes.get(id);
        if (node?.value !== undefined || (getValues(id) ?? null) === (value ?? null)) return;
        changedAt.current.set(id, at);
        enteredByUser.current.delete(id);
        setValue(id, value ?? null);
        clearMessages(id);
        for (const effect of node?.on?.change ?? [])
            if ('clear' in effect && evaluateRule(effect.when, { ...getCurrentValues(), ...context }, true))
                for (const result of effect.clear) if (!screen.nodes.has(result)) setValue(result, null);
    }

    /** False once a newer change of the component replaced its effects, or the user left. */
    const isLatest = (node: ComponentNode, controller: AbortController) =>
        isOpen.current && runningCalls.current.get(node.id)?.controller === controller;

    /**
     * Runs a `call` effect. Its answer never replaces a value that changed after it was asked for, and an
     * empty answer (e.g. unknown postcode) never removes what the user typed.
     */
    async function runCall(node: ComponentNode, effect: CallEffect, at: number, controller: AbortController) {
        setLoadingComponentIds((ids) => [...ids, node.id]);
        try {
            const body: CallRequest = {
                screen: screen.id,
                component: node.id,
                operation: effect.call,
                // With `sends`, also what the server needs to check that the effect applies.
                data: pickValuesToSend(
                    getCurrentValues(),
                    effect.sends && [...effect.sends, node.id, ...referencedFields(effect.when)],
                ),
            };
            const response = await sendPortalRequest<CallResponse>(
                `${apiPath}/call`,
                controller,
                requestTimeoutMs,
                body,
            );
            if (!isLatest(node, controller)) return true;
            if (!response.ok) {
                setError(node.id, { message: errorMessages(response.body, 'Could not load data').join(' ') });
                return false;
            }
            const { locked } = applyInputStates(screen, getValues(), initialValues, context);
            for (const [id, value] of Object.entries(response.body.values)) {
                const newer = (changedAt.current.get(id) ?? 0) > at;
                const removesTyped = !isFilled(value) && enteredByUser.current.has(id);
                if (!locked.has(id) && !newer && !removesTyped) fillField(id, value, at);
            }
            return true;
        } catch {
            if (!isLatest(node, controller)) return true;
            setError(node.id, { message: 'Could not load data, please try again' });
            return false;
        } finally {
            setLoadingComponentIds((ids) => ids.toSpliced(ids.indexOf(node.id), 1));
        }
    }

    /** Runs a component's change effects in order: set, clear, call (backend). */
    async function runEffects(node: ComponentNode, at: number, controller: AbortController) {
        let ok = true;
        for (const effect of node.on?.change ?? []) {
            const input = { ...getCurrentValues(), ...context };
            if (!evaluateRule(effect.when, input, true)) continue;
            if ('set' in effect) {
                const target = screen.nodes.get(effect.set);
                fillField(
                    effect.set,
                    convertToInputType(target?.type as InputType, evaluateExpression(effect.to, input)),
                    at,
                );
            } else if ('clear' in effect) for (const id of effect.clear) fillField(id, null, at);
            else {
                ok = (await runCall(node, effect, at, controller)) && ok;
                if (!isLatest(node, controller)) return true;
            }
        }
        return ok;
    }

    /** After a user changed a component: its effects start again, whatever they were doing. */
    function handleChange(node: ComponentNode) {
        const at = ++changeCount.current;
        changedAt.current.set(node.id, at);
        enteredByUser.current.add(node.id);
        clearMessages(node.id);
        runningCalls.current.get(node.id)?.controller.abort();
        runningCalls.current.delete(node.id);
        const controller = new AbortController();
        if (!node.on?.change?.some((e) => 'call' in e)) return void runEffects(node, at, controller);
        const entry = { controller, done: Promise.resolve(true) };
        runningCalls.current.set(node.id, entry);
        entry.done = runEffects(node, at, controller).finally(() => {
            if (runningCalls.current.get(node.id) === entry) runningCalls.current.delete(node.id);
        });
    }

    function showErrors(fields: Record<string, string>, form: string[]) {
        setFormMessages([...form]);
        const entries = Object.entries(fields);
        for (const [id, message] of entries) setError(id, { message });
        fieldToFocus.current = entries[0]?.[0];
        if (!entries.length && form.length) window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    /** One action at a time, also for clicks so close together that the button is not disabled yet. */
    async function runAction(action: BrowserAction, confirmed = false) {
        if (isActing.current) return;
        isActing.current = true;
        await performAction(action, confirmed).finally(() => (isActing.current = false));
    }

    /** Validates first, then asks for confirmation (if configured), then runs. */
    async function performAction(action: BrowserAction, confirmed: boolean) {
        isOpen.current = true;
        setActionToConfirm(undefined);
        clearFieldErrors([...screen.nodes.keys()]);
        setFormMessages([]);
        if (action.kind === 'submit' && runningCalls.current.size) {
            setRunningActionId(action.id);
            const done = await Promise.all([...runningCalls.current.values()].map((c) => c.done));
            setRunningActionId(undefined);
            if (!isOpen.current) return;
            // The message is at the field whose effect failed.
            if (done.includes(false)) return;
        }
        const values = getCurrentValues();
        if (action.kind === 'submit' && action.validate) {
            const result = validateScreen(screen, values, context, action.id);
            if (!isValid(result)) return showErrors(result.fields, result.form);
        }
        if (action.confirm && !confirmed) return setActionToConfirm(action);
        if (action.kind === 'reset') {
            stopCalls();
            // Also clears saved values that are not inputs, such as a calculated result.
            const cleared = Object.fromEntries(Object.keys(saved).map((id) => [id, null]));
            return reset({ ...cleared, ...getInitialValues(screen, {}, context) });
        }
        setRunningActionId(action.id);
        const controller = new AbortController();
        try {
            const body: ActionRequest = {
                screen: screen.id,
                action: action.id,
                savedAt,
                data: pickValuesToSend(values),
            };
            const response = await sendPortalRequest<ActionResponse>(
                `${apiPath}/action`,
                controller,
                actionTimeoutMs,
                body,
            );
            // The user left while it ran: stay where they are.
            if (!isOpen.current) return;
            if (!response.ok && response.status === 422)
                return showErrors(response.body.fields ?? {}, response.body.form ?? []);
            if (!response.ok) return setFormMessages(errorMessages(response.body, 'Something went wrong'));
            const { next, work: savedWork, values: returned } = response.body;
            // Locked until the next screen is there.
            if (next && next !== screen.id) return startNavigation(() => router.push(`${basePath}/${next}`));
            // Same screen: show the work as the server saved it.
            if (savedWork) {
                stopCalls();
                shownSavedAt.current = savedWork.savedAt;
                setLatestWork({ page: work, work: savedWork });
                return reset(getInitialValues(screen, savedWork.saved, context));
            }
            // The screen has no work any more, so the server decides what to show.
            for (const [id, value] of Object.entries(returned ?? {})) setValue(id, value);
            startNavigation(() => router.refresh());
        } catch {
            if (!isOpen.current) return;
            // The server may still have done it, so the user looks before trying again.
            const late = 'This is taking too long. Reload the page to see whether it was saved.';
            setFormMessages([controller.signal.aborted ? late : 'Network error, please try again']);
        } finally {
            setRunningActionId(undefined);
        }
    }

    // Components call the newest functions through this, so the context value need not change with them.
    const latestHandlers = useRef({ handleChange, fillField, clearMessages });
    // Before the effects of the components, which may call them.
    useLayoutEffect(() => {
        latestHandlers.current = { handleChange, fillField, clearMessages };
    });
    /** What the components get (ScreenContext.tsx). */
    const screenContext = useMemo(
        () => ({
            apiPath,
            screen,
            control,
            setValue,
            getValues,
            initialValues,
            setHidden,
            context,
            fixedValues,
            options,
            handleChange: (node: ComponentNode) => latestHandlers.current.handleChange(node),
            fillField: (id: string, to: unknown) => latestHandlers.current.fillField(id, to),
            clearMessages: (id: string) => latestHandlers.current.clearMessages(id),
        }),
        [apiPath, screen, control, setValue, getValues, initialValues, context, fixedValues, options],
    );

    return {
        screenContext,
        hidden,
        loadingComponentIds,
        formMessages,
        /** An action runs, or the next screen is loading: the form is locked. */
        isBusy,
        /** Id of the action being run. */
        runningActionId,
        /** The action that waits for the user's confirmation. */
        actionToConfirm,
        cancelConfirmation: () => setActionToConfirm(undefined),
        runAction,
    };
}
