import { evaluateRule, isDate, readValue, toNumber, type RuleInput } from './rule-evaluator.ts';
import type { Expression } from './schema/rule-schema.ts';
import type { ComponentConfig } from './schema/screen-schema.ts';

const arithmeticOperators = {
    add: (a: number, b: number) => a + b,
    sub: (a: number, b: number) => a - b,
    mul: (a: number, b: number) => a * b,
    div: (a: number, b: number) => a / b,
};

/** Whole years between two dates (YYYY-MM-DD); null when either is not a date. */
function ageFrom(value: unknown, today: unknown): number | null {
    if (!isDate(value) || !isDate(today)) return null;
    const hadBirthday = today.slice(5) >= value.slice(5);
    const age = Number(today.slice(0, 4)) - Number(value.slice(0, 4)) - (hadBirthday ? 0 : 1);
    return age >= 0 ? age : null;
}

/** Rounds halves away from zero, like the backend's HALF_UP, also for decimals such as 1.005. */
function round(v: number, digits: number): number {
    const f = 10 ** digits;
    return (Math.sign(v) * Math.round(Math.abs(v) * f * (1 + Number.EPSILON))) / f + 0;
}

/**
 * Computes a value. Arithmetic on a missing operand gives null (not NaN), so computed fields
 * stay empty until their inputs are filled.
 */
export function evaluateExpression(expr: Expression | undefined, input: RuleInput): unknown {
    if (expr === undefined || expr === null || typeof expr !== 'object') return expr;
    if ('var' in expr) return readValue(input, expr.var);
    if ('concat' in expr) return expr.concat.map((e) => evaluateExpression(e, input) ?? '').join('');
    if ('ageFrom' in expr) return ageFrom(evaluateExpression(expr.ageFrom, input), input.$today);
    if ('if' in expr)
        return evaluateExpression(evaluateRule(expr.if[0], input) ? expr.if[1] : expr.if[2], input);
    if ('round' in expr) {
        const v = toNumber(evaluateExpression(expr.round[0], input));
        return Number.isNaN(v) ? null : round(v, expr.round[1]);
    }
    const [op, parts] = Object.entries(expr)[0] as [keyof typeof arithmeticOperators, Expression[]];
    const values = parts.map((e) => toNumber(evaluateExpression(e, input)));
    const result = values.length ? values.reduce(arithmeticOperators[op]) : 0;
    return Number.isFinite(result) ? result : null;
}

/** Parameters of a component's `optionsFrom` lookup, computed from the current values. */
export const lookupParams = (c: ComponentConfig, input: RuleInput): Record<string, string> =>
    Object.fromEntries(
        Object.entries(c.optionsFrom?.params ?? {}).map(([k, e]) => [
            k,
            String(evaluateExpression(e, input) ?? ''),
        ]),
    );
