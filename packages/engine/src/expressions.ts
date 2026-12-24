import { evaluate, read, toNumber, type Input } from './rules.ts';
import type { Expr } from './schema/rules.ts';
import type { ComponentProps } from './schema/screen.ts';

const arithmetic = {
    add: (a: number, b: number) => a + b,
    sub: (a: number, b: number) => a - b,
    mul: (a: number, b: number) => a * b,
    div: (a: number, b: number) => a / b,
};

/** Whole years between a date (YYYY-MM-DD) and `today`. */
export function ageFrom(value: unknown, today = new Date()): number | null {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [y, m, d] = value.split('-').map(Number) as [number, number, number];
    let age = today.getFullYear() - y;
    if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age--;
    return age >= 0 ? age : null;
}

/**
 * Computes a value. Arithmetic on a missing operand gives null (not NaN), so computed fields
 * stay empty until their inputs are filled.
 */
export function compute(expr: Expr | undefined, input: Input): unknown {
    if (expr === undefined || expr === null || typeof expr !== 'object') return expr;
    if ('var' in expr) return read(input, expr.var);
    if ('concat' in expr) return expr.concat.map((e) => compute(e, input) ?? '').join('');
    if ('ageFrom' in expr) return ageFrom(compute(expr.ageFrom, input));
    if ('if' in expr) return compute(evaluate(expr.if[0], input) ? expr.if[1] : expr.if[2], input);
    if ('round' in expr) {
        const v = toNumber(compute(expr.round[0], input));
        const f = 10 ** expr.round[1];
        return Number.isNaN(v) ? null : Math.round(v * f) / f;
    }
    const [op, parts] = Object.entries(expr)[0] as [keyof typeof arithmetic, Expr[]];
    const values = parts.map((e) => toNumber(compute(e, input)));
    const result = values.length ? values.reduce(arithmetic[op]) : 0;
    return Number.isFinite(result) ? result : null;
}

/** Parameters of a component's `optionsFrom` lookup, computed from the current values. */
export const lookupParams = (c: ComponentProps, input: Input): Record<string, string> =>
    Object.fromEntries(
        Object.entries(c.optionsFrom?.params ?? {}).map(([k, e]) => [k, String(compute(e, input) ?? '')]),
    );
