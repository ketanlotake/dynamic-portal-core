import type { Rule } from './schema.ts';

/** Values rules and expressions read: form data plus context ($tenant, $tenants, $product, $role). */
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

/** Pure and synchronous; identical in browser, server and tools. `fallback` is used when no rule is set. */
export function evaluate(rule: Rule | undefined, input: Input, fallback = false): boolean {
    if (rule === undefined) return fallback;
    if (typeof rule === 'boolean') return rule;
    if ('all' in rule) return rule.all.every((r) => evaluate(r, input));
    if ('any' in rule) return rule.any.some((r) => evaluate(r, input));
    if ('not' in rule) return !evaluate(rule.not, input);

    const value = read(input, rule.var);
    const n = typeof value === 'number' ? value : value === '' || value == null ? NaN : Number(value);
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
