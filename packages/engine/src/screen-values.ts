import type { InputType } from './component-catalogue.ts';
import { compute } from './expression-evaluator.ts';
import { filledByEffects, isChoice, isInput, isToggle, visibleInputs } from './input-validation.ts';
import { evaluate, fieldsRead, isFilled, toNumber, type Input, type Values } from './rule-evaluator.ts';
import type { Option } from './schema/screen-schema.ts';
import { walk, type BrowserScreen, type Tree, type TreeNode } from './component-tree.ts';

/**
 * Who owns which value. Browser and server use these same functions.
 *
 *   context   $tenant, $product, $today…   the server; nothing can replace it
 *   data      what users entered           the inputs of the screen being sent
 *             (a disabled one keeps its start value, a hidden one counts as empty: see `settle`)
 *   computed  inputs with `value`          always calculated, never taken from the browser
 *   results   what operations returned     the backend; dropped when a field that clears them changes
 */
export type Saved = Readonly<{ data: Values; results: Values }>;

/**
 * Inputs ordered so that each comes after the ones its `value` or `default` reads, whatever their
 * order on the screen. Fails on fields that read each other in a circle (also in pnpm check:config).
 */
export function inputsInOrder(tree: Tree): TreeNode[] {
    const done = new Set<TreeNode>();
    const visit = (node: TreeNode | undefined, trail: readonly string[]) => {
        if (!node || done.has(node) || !isInput(node)) return;
        if (trail.includes(node.id))
            throw new Error(`"value" / "default" in a circle: ${[...trail, node.id].join(' → ')}`);
        for (const id of fieldsRead(node.value ?? node.default))
            visit(tree.nodes.get(id.split('.')[0]!), [...trail, node.id]);
        done.add(node);
    };
    for (const node of walk(tree)) visit(node, []);
    return [...done];
}

/** `values` with every computed (`value`) field calculated; a hidden one is empty, like any hidden input. */
function withComputed(tree: Tree, values: Input, context: Input, hidden: ReadonlySet<string>): Values {
    const out = { ...values };
    for (const { id, value } of inputsInOrder(tree))
        if (value !== undefined)
            out[id] = hidden.has(id) ? null : (compute(value, { ...out, ...context }) ?? null);
    return out;
}

/** What a screen starts with: saved values; where there are none, the field's default; computed fields. */
export function startValues(tree: Tree, saved: Input, context: Input): Values {
    const out = { ...saved };
    for (const c of inputsInOrder(tree)) {
        if (c.value === undefined && out[c.id] !== undefined) continue;
        const input = { ...out, ...context };
        if (c.value !== undefined) out[c.id] = compute(c.value, input) ?? null;
        else if (c.default !== undefined) out[c.id] = toType(c.type as InputType, compute(c.default, input));
        else out[c.id] = isToggle(c) ? false : null;
    }
    return out;
}

/** Whether a value sent by the browser or returned by the backend has its input's real type. Empty always has. */
function isOfType(type: InputType, value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (type === 'checkbox' || type === 'switch') return typeof value === 'boolean';
    if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
    return typeof value === 'string';
}

/** The result of a `default` or `set` expression as its input type stores it; null when it cannot be one. */
export function toType(type: InputType, value: unknown): unknown {
    if (type === 'number') return Number.isNaN(toNumber(value)) ? null : toNumber(value);
    const text = type !== 'checkbox' && type !== 'switch';
    if (text && (typeof value === 'number' || typeof value === 'boolean')) return String(value);
    return isOfType(type, value) ? (value ?? null) : null;
}

type Settled = {
    values: Values;
    /** Hidden inputs (and their kept labels). */
    hidden: ReadonlySet<string>;
    /** Disabled inputs that keep their start value. */
    locked: ReadonlySet<string>;
};

/**
 * What the values of a screen really are, by the state of each input. Browser and server use it, so
 * what is shown, validated, calculated and saved always agree:
 *
 *   hidden     counts as empty
 *   disabled   keeps its start value (saved, else default), unless an effect fills it
 *   computed   calculated from the values left
 *
 * Hiding one input can show or hide another, so it repeats until nothing changes (rules that
 * contradict themselves stop after one round per input).
 */
export function settle(tree: Tree, values: Input, start: Input, context: Input): Settled {
    const inputs = walk(tree).filter(isInput);
    const editable = inputs.filter((c) => c.value === undefined);
    const filled = filledByEffects(tree);
    const same = (a: ReadonlySet<string>, b: ReadonlySet<string>) =>
        a.size === b.size && [...a].every((x) => b.has(x));
    let hidden: ReadonlySet<string> = new Set();
    let locked: ReadonlySet<string> = new Set();
    for (let round = 0; ; round++) {
        const left = { ...values };
        for (const id of locked) left[id] = start[id] ?? null;
        for (const id of hidden) left[id] = null;
        const out = withComputed(tree, left, context, hidden);
        const input = { ...out, ...context };
        const shown = new Set(visibleInputs(tree, input).map((c) => c.id));
        const nowHidden = new Set(
            inputs
                .filter((c) => !shown.has(c.id))
                .flatMap((c) => (c.keepLabel ? [c.id, `${c.id}Label`] : [c.id])),
        );
        const nowLocked = new Set(
            editable
                .filter((c) => shown.has(c.id) && !filled.has(c.id) && evaluate(c.disabled, input))
                .map((c) => c.id),
        );
        if ((same(hidden, nowHidden) && same(locked, nowLocked)) || round > inputs.length)
            return { values: out, hidden, locked };
        hidden = nowHidden;
        locked = nowLocked;
    }
}

/**
 * `settle` with the labels of the chosen options. A label can decide what another field is or shows, whose
 * own label can decide the next one, so it repeats until the labels stay the same (at most once per component).
 */
export function settleLabels(
    tree: Tree,
    values: Input,
    start: Input,
    context: Input,
    before: Input,
    options: Readonly<Record<string, Option[]>>,
): { values: Values; labels: Values } {
    let labels: Values = {};
    for (let round = 0; ; round++) {
        const settled = settle(tree, { ...values, ...labels }, start, context).values;
        const next = labelsOf(tree, settled, before, options);
        const same = Object.keys(next).every((id) => next[id] === labels[id]);
        if (same || round > tree.nodes.size) return { values: { ...settled, ...next }, labels: next };
        labels = next;
    }
}

/**
 * The saved values a screen uses: those of its inputs and what its texts, rules and effects read. The
 * browser gets only these, however much the work holds from other screens.
 */
export function savedFor(screen: BrowserScreen, { data, results }: Saved): Values {
    const nodes = walk(screen);
    const used = new Set([
        ...nodes.flatMap((c) => [c.id, `${c.id}Label`]),
        ...fieldsRead(nodes, screen.validations, screen.actions).map((id) => id.split('.')[0]!),
    ]);
    return Object.fromEntries(Object.entries({ ...data, ...results }).filter(([id]) => used.has(id)));
}

/**
 * The inputs the server needs to know what `ids` really are: they, and every input that decides
 * whether they are shown, disabled or how they are calculated (see `settle`). Without `ids`: all.
 * Computed inputs are left out, because the server calculates them.
 */
export function inputsToSend(tree: Tree, ids: readonly string[] = [...tree.nodes.keys()]): string[] {
    const needed = new Set<string>();
    const visit = (id: string) => {
        if (needed.has(id)) return;
        needed.add(id);
        const node = tree.nodes.get(id);
        for (const read of fieldsRead(node?.visible, node?.disabled, node?.value, node?.optionsFrom))
            visit(read.split('.')[0]!);
        if (node?.parentId) visit(node.parentId);
        if (node) return;
        // Not a component: a kept label comes from its choice, a result is gone once an input clears it.
        visit(id.replace(/Label$/, ''));
        for (const c of walk(tree))
            for (const e of c.on?.change ?? [])
                if ('clear' in e && e.clear.includes(id)) [c.id, ...fieldsRead(e.when)].forEach(visit);
    };
    ids.forEach(visit);
    return [...needed].filter((id) => {
        const node = tree.nodes.get(id);
        return node && isInput(node) && node.value === undefined;
    });
}

/**
 * The server's view of a sent screen: only its own editable inputs are taken from the browser, on top
 * of the saved values. A changed field drops the saved results its `clear` effects name, so a result
 * never stays next to inputs it was not calculated from. `options`: choices of lookup fields by id, for
 * the kept labels that rules read. `wrongType`: inputs whose sent value is not of their type (never
 * happens from our screens).
 */
export function acceptValues(
    tree: Tree,
    sent: Input,
    saved: Saved,
    context: Input,
    options: Readonly<Record<string, Option[]>> = {},
): { values: Values; results: Values; wrongType: string[] } {
    const start = startValues(tree, { ...saved.data, ...saved.results }, context);
    const inputs = walk(tree).filter((c) => isInput(c) && c.value === undefined && Object.hasOwn(sent, c.id));
    const wrongType = inputs.filter((c) => !isOfType(c.type as InputType, sent[c.id])).map((c) => c.id);
    const entered: Values = Object.fromEntries(
        inputs.filter((c) => !wrongType.includes(c.id)).map((c) => [c.id, sent[c.id] ?? null]),
    );

    const { values: settled, labels } = settleLabels(
        tree,
        { ...start, ...entered },
        start,
        context,
        saved.data,
        options,
    );
    const input = { ...settled, ...context };
    const results = { ...saved.results };
    // A hidden field counts as empty but was not changed by the user.
    for (const c of visibleInputs(tree, input)) {
        if (c.value !== undefined || input[c.id] === start[c.id]) continue;
        for (const effect of c.on?.change ?? [])
            if ('clear' in effect && evaluate(effect.when, input, true))
                for (const id of effect.clear) delete results[id];
    }
    const kept = startValues(tree, { ...saved.data, ...results, ...entered, ...labels }, context);
    return { values: settle(tree, kept, start, context).values, results, wrongType };
}

/**
 * Splits what an operation returned: values of this screen's inputs, and everything else. A computed
 * input is always calculated, so a returned value for it is left out. Fails on a value of the wrong type.
 */
export function splitReturned(tree: Tree, returned: Input): { inputs: Values; others: Values } {
    const inputs: Values = {};
    const others: Values = {};
    for (const [id, value] of Object.entries(returned)) {
        const node = tree.nodes.get(id);
        if (!node || !isInput(node)) others[id] = value;
        else if (!isOfType(node.type as InputType, value))
            throw new TypeError(`"${id}" is not a value for a ${node.type}: ${JSON.stringify(value)}`);
        else if (node.value === undefined) inputs[id] = value ?? null;
    }
    return { inputs, others };
}

/**
 * Chosen values that are not one of their options, as `{ id: null }`. For actions that do not validate
 * (e.g. Back), so they never save such a value. Options that could not be loaded: only the saved value stays.
 */
export function unknownChoices(
    tree: Tree,
    values: Input,
    before: Input,
    context: Input,
    options: Readonly<Record<string, Option[]>>,
): Values {
    const unknown = visibleInputs(tree, { ...values, ...context }).filter((c) => {
        if (c.type !== 'select' && c.type !== 'radio') return false;
        const value = values[c.id];
        if (c.value !== undefined || !isFilled(value)) return false;
        const known = c.options ?? options[c.id];
        return known ? !isChoice(known, value) : value !== before[c.id];
    });
    return Object.fromEntries(unknown.map((c) => [c.id, null]));
}

/** For `keepLabel`: the labels of the chosen options, looked up here and never taken from the browser. */
export function labelsOf(
    tree: Tree,
    values: Input,
    before: Input,
    options: Readonly<Record<string, Option[]>>,
): Values {
    const labels = walk(tree).filter((c) => c.keepLabel);
    return Object.fromEntries(
        labels.map(({ id, options: fixed }) => {
            const value = values[id];
            const chosen = (fixed ?? options[id])?.find((o) => o.value === value);
            // Choices that could not be loaded: an unchanged value keeps its saved label.
            const kept = isFilled(value) && value === before[id] ? before[`${id}Label`] : null;
            return [`${id}Label`, chosen?.label ?? kept ?? null];
        }),
    );
}

/**
 * Data to save after a screen was sent: its visible inputs and their kept labels. Hidden inputs are removed.
 * `values` are settled (see `settle`).
 */
export function dataToSave(
    tree: Tree,
    values: Input,
    before: Input,
    context: Input,
    options: Readonly<Record<string, Option[]>>,
): Values {
    const data: Values = { ...before, ...labelsOf(tree, values, before, options) };
    const shown = new Set(visibleInputs(tree, { ...values, ...context }).map((c) => c.id));
    for (const c of walk(tree).filter(isInput)) {
        if (shown.has(c.id)) data[c.id] = values[c.id];
        else {
            delete data[c.id];
            if (c.keepLabel) delete data[`${c.id}Label`];
        }
    }
    return data;
}
