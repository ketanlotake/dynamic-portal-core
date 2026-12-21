import { catalogue, isComponentType, type InputType } from './catalogue.ts';
import { compute } from './expressions.ts';
import { evaluate, isFilled, type Input } from './rules.ts';
import type { Component, Screen } from './schema.ts';

type FieldType = { check?: (value: unknown, c: Component) => string | undefined };

const textCheck = (value: unknown, c: Component) => {
    const s = String(value);
    if (typeof c.maxLength === 'number' && s.length > c.maxLength) return `At most ${c.maxLength} characters`;
    if (typeof c.pattern === 'string' && !new RegExp(c.pattern).test(s))
        return typeof c.patternMessage === 'string' ? c.patternMessage : 'Invalid format';
    return undefined;
};

const optionCheck = (v: unknown, c: Component) =>
    c.options && !c.options.some((o) => o.value === v) ? 'Choose one of the options' : undefined;

/** How each input type's value is checked. TypeScript requires one entry per catalogue input. */
export const fieldTypes: Readonly<Record<InputType, FieldType>> = {
    text: { check: textCheck },
    textarea: { check: textCheck },
    email: {
        check: (v) => (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v)) ? undefined : 'Enter a valid email'),
    },
    number: {
        check: (v, c) => {
            const n = Number(v);
            if (Number.isNaN(n)) return 'Enter a number';
            if (typeof c.min === 'number' && n < c.min) return `Minimum is ${c.min}`;
            if (typeof c.max === 'number' && n > c.max) return `Maximum is ${c.max}`;
            return undefined;
        },
    },
    date: {
        check: (v) =>
            /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(String(v)))
                ? undefined
                : 'Enter a valid date',
    },
    select: { check: optionCheck },
    radio: { check: optionCheck },
    checkbox: {},
    switch: {},
};

export const isInput = (c: Component) => isComponentType(c.type) && catalogue[c.type].kind === 'input';
const isChecked = (c: Component) => c.type === 'checkbox' || c.type === 'switch';

/** Visible inputs for the given values. A hidden parent hides its children. */
export function visibleInputs(nodes: readonly Component[], input: Input): Component[] {
    return nodes.flatMap((n) => {
        if (!evaluate(n.visible, input, true)) return [];
        return [...(isInput(n) ? [n] : []), ...visibleInputs(n.children ?? [], input)];
    });
}

/** Computed (`value`) fields filled in from their expressions. */
export function withComputed(nodes: readonly Component[], data: Record<string, unknown>, context: Input) {
    const out = { ...data };
    for (const field of visibleInputs(nodes, { ...context, ...data }))
        if (field.value !== undefined) out[field.id] = compute(field.value, { ...context, ...out });
    return out;
}

export type ValidationResult = { fields: Record<string, string>; form: string[] };

/**
 * Field checks (required, type, field validations) and screen validations for one action.
 * Runs the same in the browser (instant feedback) and on the server (the real gate).
 */
export function validateScreen(
    screen: Pick<Screen, 'components' | 'validations'>,
    data: Readonly<Record<string, unknown>>,
    context: Input,
    actionId: string,
): ValidationResult {
    const input = { ...context, ...data };
    const fields: Record<string, string> = {};
    for (const field of visibleInputs(screen.components, input)) {
        if (evaluate(field.disabled, input)) continue;
        const value = data[field.id];
        const empty = isChecked(field) ? value !== true : !isFilled(value);
        if (empty) {
            if (evaluate(field.required, input)) fields[field.id] = 'Required';
            continue;
        }
        const message =
            fieldTypes[field.type as InputType].check?.(value, field) ??
            field.validations?.find((v) => !evaluate(v.rule, input))?.message;
        if (message) fields[field.id] = message;
    }
    const form: string[] = [];
    for (const v of screen.validations) {
        if (v.actions && !v.actions.includes(actionId)) continue;
        if (evaluate(v.rule, input)) continue;
        if (v.field && !fields[v.field]) fields[v.field] = v.message;
        else if (!v.field) form.push(v.message);
    }
    return { fields, form };
}

export const isValid = (r: ValidationResult) => Object.keys(r.fields).length === 0 && r.form.length === 0;

/** Values of visible inputs only (plus their kept labels), so hidden or unknown keys never reach the backend. */
export function pickVisible(
    nodes: readonly Component[],
    data: Readonly<Record<string, unknown>>,
    context: Input,
) {
    const out: Record<string, unknown> = {};
    for (const field of visibleInputs(nodes, { ...context, ...data })) {
        if (field.id in data) out[field.id] = data[field.id];
        if (field.keepLabel && `${field.id}Label` in data) out[`${field.id}Label`] = data[`${field.id}Label`];
    }
    return out;
}

/** Ids of inputs that are not visible, so the store can drop stale values (e.g. employer after unticking). */
export function hiddenInputs(nodes: readonly Component[], input: Input): string[] {
    const visible = new Set(visibleInputs(nodes, input).map((c) => c.id));
    const all = (ns: readonly Component[]): Component[] => ns.flatMap((n) => [n, ...all(n.children ?? [])]);
    return all(nodes)
        .filter((c) => isInput(c) && !visible.has(c.id))
        .map((c) => c.id);
}
