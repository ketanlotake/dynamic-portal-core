import { evaluate, type RuleInput } from './rules.ts';
import type { Component } from './schema.ts';

/**
 * Component types that hold a value, and how that value is checked. A type not listed here is
 * layout or display only (section, heading, text, summary…). Adding an input type = one entry
 * here + one renderer in src/ui/registry.tsx.
 */
type FieldType = {
    empty: (value: unknown) => boolean;
    check?: (value: unknown, component: Component) => string | undefined;
};

const isBlank = (v: unknown) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

const textCheck = (value: unknown, c: Component) => {
    const s = String(value);
    if (typeof c.maxLength === 'number' && s.length > c.maxLength) return `At most ${c.maxLength} characters`;
    if (typeof c.pattern === 'string' && !new RegExp(c.pattern).test(s))
        return typeof c.patternMessage === 'string' ? c.patternMessage : 'Invalid format';
    return undefined;
};

export const fieldTypes: Readonly<Record<string, FieldType>> = {
    text: { empty: isBlank, check: textCheck },
    textarea: { empty: isBlank, check: textCheck },
    email: {
        empty: isBlank,
        check: (v) => (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v)) ? undefined : 'Enter a valid email'),
    },
    number: {
        empty: isBlank,
        check: (v, c) => {
            const n = Number(v);
            if (Number.isNaN(n)) return 'Enter a number';
            if (typeof c.min === 'number' && n < c.min) return `Minimum is ${c.min}`;
            if (typeof c.max === 'number' && n > c.max) return `Maximum is ${c.max}`;
            return undefined;
        },
    },
    date: { empty: isBlank, check: (v) => (Number.isNaN(Date.parse(String(v))) ? 'Enter a valid date' : undefined) },
    select: {
        empty: isBlank,
        check: (v, c) =>
            Array.isArray(c.options) && !c.options.some((o: { value: string }) => o.value === v)
                ? 'Choose one of the options'
                : undefined,
    },
    radio: {
        empty: isBlank,
        check: (v, c) =>
            Array.isArray(c.options) && !c.options.some((o: { value: string }) => o.value === v)
                ? 'Choose one of the options'
                : undefined,
    },
    checkbox: { empty: (v) => v !== true },
};

export const isField = (c: Component) => c.type in fieldTypes;

/** Visible input components of a screen for the given values (a hidden parent hides its children). */
export function visibleFields(nodes: readonly Component[], input: RuleInput): Component[] {
    return nodes.flatMap((n) => {
        if (!evaluate(n.visible, input, true)) return [];
        return [...(isField(n) ? [n] : []), ...visibleFields(n.children ?? [], input)];
    });
}

/** Field id → message. Empty object = valid. Runs the same in browser and server. */
export function validate(
    nodes: readonly Component[],
    data: Readonly<Record<string, unknown>>,
    context: RuleInput,
): Record<string, string> {
    const input = { ...context, ...data };
    const errors: Record<string, string> = {};
    for (const field of visibleFields(nodes, input)) {
        if (evaluate(field.disabled, input)) continue;
        const type = fieldTypes[field.type]!;
        const value = data[field.id];
        if (type.empty(value)) {
            if (evaluate(field.required, input)) errors[field.id] = 'Required';
            continue;
        }
        const message = type.check?.(value, field);
        if (message) errors[field.id] = message;
    }
    return errors;
}

/** Keeps only values of visible fields, so hidden or unknown keys never reach the store. */
export function pickVisible(
    nodes: readonly Component[],
    data: Readonly<Record<string, unknown>>,
    context: RuleInput,
): Record<string, unknown> {
    const input = { ...context, ...data };
    const out: Record<string, unknown> = {};
    for (const field of visibleFields(nodes, input)) if (field.id in data) out[field.id] = data[field.id];
    return out;
}
