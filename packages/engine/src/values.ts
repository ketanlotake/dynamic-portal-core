import type { InputType } from './catalogue.ts';
import { compute } from './expressions.ts';
import { isInput, isToggle, visibleInputs } from './fields.ts';
import { evaluate, fieldsRead, toNumber, type Input, type Values } from './rules.ts';
import type { Option } from './schema/screen.ts';
import { walk, type Tree, type TreeNode } from './tree.ts';

/**
 * Who owns which value. Browser and server use these same functions.
 *
 *   context   $tenant, $product, $today…   the server; nothing can replace it
 *   data      what users entered           the inputs of the screen being sent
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

/** `values` with every computed (`value`) field calculated, shown or not. */
export function withComputed(tree: Tree, values: Input, context: Input): Values {
    const out = { ...values };
    for (const { id, value } of inputsInOrder(tree))
        if (value !== undefined) out[id] = compute(value, { ...out, ...context }) ?? null;
    return out;
}

/** What a screen starts with: saved values; where there are none, the field's default; computed fields. */
export function startValues(tree: Tree, saved: Input, context: Input): Values {
    const out = { ...saved };
    for (const c of inputsInOrder(tree)) {
        if (c.value === undefined && out[c.id] !== undefined) continue;
        const start = c.value ?? c.default;
        out[c.id] =
            start !== undefined
                ? (compute(start, { ...out, ...context }) ?? null)
                : isToggle(c)
                  ? false
                  : null;
    }
    return out;
}

/** A sent value as its input type stores it; null when it cannot be one (never happens from our screens). */
function clean(type: InputType, value: unknown): unknown {
    if (type === 'checkbox' || type === 'switch') return typeof value === 'boolean' ? value : null;
    if (type === 'number') return Number.isNaN(toNumber(value)) ? null : toNumber(value);
    return typeof value === 'string' ? value : null;
}

/**
 * The server's view of a sent screen: only its own editable inputs are taken from the browser, on top
 * of the saved values. A changed field drops the saved results its `clear` effects name, so a result
 * never stays next to inputs it was not calculated from.
 */
export function acceptValues(
    tree: Tree,
    sent: Input,
    saved: Saved,
    context: Input,
): { values: Values; results: Values } {
    const start = startValues(tree, { ...saved.data, ...saved.results }, context);
    const inputs = walk(tree).filter((c) => isInput(c) && c.value === undefined);
    const entered: Values = {};
    for (const c of inputs)
        if (Object.hasOwn(sent, c.id)) entered[c.id] = clean(c.type as InputType, sent[c.id]);

    const input = { ...withComputed(tree, { ...start, ...entered }, context), ...context };
    const results = { ...saved.results };
    // A hidden field keeps its value in the browser only, so it is not a change.
    for (const c of visibleInputs(tree, input)) {
        if (c.value !== undefined || input[c.id] === start[c.id]) continue;
        for (const effect of c.on?.change ?? [])
            if ('clear' in effect && evaluate(effect.when, input, true))
                for (const id of effect.clear) delete results[id];
    }
    const values = startValues(tree, { ...saved.data, ...results, ...entered }, context);
    return { values, results };
}

/**
 * Data to save after a screen was sent: its visible inputs and, for `keepLabel`, the label of the
 * chosen option, looked up here and never taken from the browser. Hidden inputs are removed.
 */
export function dataToSave(
    tree: Tree,
    values: Input,
    before: Input,
    context: Input,
    options: Readonly<Record<string, Option[]>>,
): Values {
    const data: Values = { ...before };
    const shown = new Set(visibleInputs(tree, { ...values, ...context }).map((c) => c.id));
    const inputs = walk(tree).filter(isInput);
    // Without the hidden values, fields that depended on them are hidden too.
    const left: Values = { ...values, ...context };
    for (const c of inputs) if (!shown.has(c.id)) delete left[c.id];
    const stillShown = new Set(visibleInputs(tree, left).map((c) => c.id));

    for (const c of inputs) {
        const value = values[c.id];
        const label = `${c.id}Label`;
        if (!shown.has(c.id) || !stillShown.has(c.id)) {
            delete data[c.id];
            if (c.keepLabel) delete data[label];
            continue;
        }
        data[c.id] = value;
        if (!c.keepLabel) continue;
        const chosen = (c.options ?? options[c.id])?.find((o) => o.value === value);
        // Choices that could not be loaded: an unchanged value keeps its saved label.
        data[label] = chosen?.label ?? (value === before[c.id] ? (before[label] ?? null) : null);
    }
    return data;
}
