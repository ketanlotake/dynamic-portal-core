import type { Rule } from './schema.ts';

/** Values a rule can read: form data plus context (`$tenant`, `$product`, `$tenants`, `$role`). */
export type RuleInput = Readonly<Record<string, unknown>>;

/** Reads `a.b.c` paths so nested data (e.g. a group of fields) can be tested too. */
function read(input: RuleInput, path: string): unknown {
    let value: unknown = input;
    for (const part of path.split('.')) {
        if (value === null || typeof value !== 'object') return undefined;
        value = (value as Record<string, unknown>)[part];
    }
    return value;
}

function isFilled(value: unknown): boolean {
    if (value === undefined || value === null) return false;
    if (typeof value === 'string') return value.trim() !== '';
    if (Array.isArray(value)) return value.length > 0;
    return true;
}

/** Pure, synchronous and the same on browser and server. Unknown shapes evaluate to false. */
export function evaluate(rule: Rule | undefined, input: RuleInput, fallback = false): boolean {
    if (rule === undefined) return fallback;
    if (typeof rule === 'boolean') return rule;
    if ('all' in rule) return rule.all.every((r) => evaluate(r, input));
    if ('any' in rule) return rule.any.some((r) => evaluate(r, input));
    if ('not' in rule) return !evaluate(rule.not, input);

    const value = read(input, rule.var);
    const n = typeof value === 'number' ? value : Number(value);
    if (rule.eq !== undefined && value !== rule.eq) return false;
    if (rule.ne !== undefined && value === rule.ne) return false;
    if (rule.gt !== undefined && !(n > rule.gt)) return false;
    if (rule.gte !== undefined && !(n >= rule.gte)) return false;
    if (rule.lt !== undefined && !(n < rule.lt)) return false;
    if (rule.lte !== undefined && !(n <= rule.lte)) return false;
    if (rule.in !== undefined && !rule.in.includes(value as never)) return false;
    if (rule.has !== undefined && !(Array.isArray(value) && value.includes(rule.has))) return false;
    if (rule.filled !== undefined && isFilled(value) !== rule.filled) return false;
    return true;
}
