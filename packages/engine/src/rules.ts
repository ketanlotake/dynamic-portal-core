import type { Rule } from './schema/rules.ts';

/** Values rules and expressions read: form data plus context ($tenant, $tenants, $product). */
export type Input = Readonly<Record<string, unknown>>;

/** Reads `a.b.c` so nested values can be tested too. */
export function read(input: Input, path: string): unknown {
    let value: unknown = input;
    for (const part of path.split('.')) {
        if (value === null || typeof value !== 'object') return undefined;
        value = (value as Record<string, unknown>)[part];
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

/** A number, or NaN when empty or not numeric. */
export const toNumber = (v: unknown) => (v === '' || v == null ? NaN : Number(v));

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

/**
 * Field ids a rule, expression or text reads: every `{ "var": id }`, every `{{id}}` in text and
 * every `field` of a list item. Context values ($tenant…) are left out; they never change on a
 * screen. Lets the renderer re-draw a component only when a value it reads changes.
 */
export function fieldsRead(...items: unknown[]): string[] {
    const found = new Set<string>();
    const visit = (item: unknown): void => {
        if (typeof item === 'string') {
            for (const m of item.matchAll(/\{\{\s*([\w$.-]+)\s*\}\}/g)) found.add(m[1]!);
        } else if (Array.isArray(item)) item.forEach(visit);
        else if (item && typeof item === 'object') {
            const o = item as Record<string, unknown>;
            if (typeof o.var === 'string') found.add(o.var);
            if (typeof o.field === 'string') found.add(o.field);
            Object.values(o).forEach(visit);
        }
    };
    items.forEach(visit);
    return [...found].filter((id) => !id.startsWith('$'));
}
