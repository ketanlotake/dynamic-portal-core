import type { Rule } from './schema/rule-schema.ts';

/** Field id → value. The fields come from config, so their types are only known at run time. */
export type Values = Record<string, unknown>;

/** Values rules and expressions read: form data plus context ($tenant, $tenants, $product, $today). */
export type Input = Readonly<Values>;

/** Reads `a.b.c` so nested values can be tested too. */
export function read(input: Input, path: string): unknown {
    let value: unknown = input;
    for (const part of path.split('.')) {
        if (value === null || typeof value !== 'object') return undefined;
        value = (value as Values)[part];
    }
    return value;
}

export function isFilled(value: unknown): boolean {
    if (value === undefined || value === null) return false;
    if (typeof value === 'string') return value.trim() !== '';
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'number') return !Number.isNaN(value);
    return true;
}

/** A number, or NaN when empty or not a plain decimal number (the backend reads numbers the same way). */
export function toNumber(v: unknown): number {
    if (typeof v === 'string' && /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?\s*$/i.test(v)) return Number(v);
    return typeof v === 'number' && Number.isFinite(v) ? v : NaN;
}

/** A real calendar date written YYYY-MM-DD (2026-02-30 is not one). */
export function isDate(v: unknown): v is string {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
    const date = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(v);
}

/** Pure and synchronous; identical in browser, server and tools. `fallback` is used when no rule is set. */
export function evaluate(rule: Rule | undefined, input: Input, fallback = false): boolean {
    if (rule === undefined) return fallback;
    if (typeof rule === 'boolean') return rule;
    if ('all' in rule) return rule.all.every((r) => evaluate(r, input));
    if ('any' in rule) return rule.any.some((r) => evaluate(r, input));
    if ('not' in rule) return !evaluate(rule.not, input);

    const value = read(input, rule.var);
    const n = toNumber(value);
    if (rule.eq !== undefined && value !== rule.eq) return false;
    if (rule.ne !== undefined && value === rule.ne) return false;
    if (rule.gt !== undefined && !(n > rule.gt)) return false;
    if (rule.gte !== undefined && !(n >= rule.gte)) return false;
    if (rule.lt !== undefined && !(n < rule.lt)) return false;
    if (rule.lte !== undefined && !(n <= rule.lte)) return false;
    if (rule.in !== undefined && !rule.in.includes(value as never)) return false;
    if (rule.has !== undefined && !(Array.isArray(value) && value.includes(rule.has))) return false;
    if (rule.filled !== undefined && isFilled(value) !== rule.filled) return false;
    if (rule.matches !== undefined && !(typeof value === 'string' && new RegExp(rule.matches).test(value)))
        return false;
    return true;
}

/** `{{field}}` in a text, replaced by the field's value. */
export const textField = /\{\{\s*([\w$.-]+)\s*\}\}/g;

/**
 * Field ids a rule, expression or text reads: every `{ "var": id }`, every `{{id}}` in text and
 * every `field` of a list item. Context values ($tenant…) are left out; they never change on a
 * screen. Lets the renderer re-draw a component only when a value it reads changes.
 */
export function fieldsRead(...items: unknown[]): string[] {
    const found = new Set<string>();
    const visit = (item: unknown): void => {
        if (typeof item === 'string') {
            for (const m of item.matchAll(textField)) found.add(m[1]!);
        } else if (Array.isArray(item)) item.forEach(visit);
        else if (item && typeof item === 'object') {
            const o = item as Values;
            if (typeof o.var === 'string') found.add(o.var);
            if (typeof o.field === 'string') found.add(o.field);
            Object.values(o).forEach(visit);
        }
    };
    items.forEach(visit);
    return [...found].filter((id) => !id.startsWith('$'));
}
