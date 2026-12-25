import { z } from 'zod';

/**
 * The configuration language: every JSON file under config/ is checked against the schemas in this
 * folder, and JSON Schemas for editors and AI agents are generated from them (pnpm generate).
 * This file: ids, rules and expressions.
 */

// ------------------------------------------------------------------------------------------ rules

/** Id of a tenant, product, screen or flow; also its file name. */
export const IdSchema = z.string().regex(/^[a-z][a-z0-9-]*$/, 'ids are lower-case letters, digits and -');

const ScalarSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** A regular expression that compiles, so a wrong one fails when the file is read, not when it is used. */
export const RegexSchema = z.string().refine((text) => {
    try {
        return !!new RegExp(text);
    } catch {
        return false;
    }
}, 'not a valid regular expression');

/** A test on one value. `var` reads form data or context ($tenant, $tenants, $product, $today). */
const ConditionSchema = z
    .strictObject({
        var: z.string().min(1),
        eq: ScalarSchema.optional(),
        ne: ScalarSchema.optional(),
        gt: z.number().optional(),
        gte: z.number().optional(),
        lt: z.number().optional(),
        lte: z.number().optional(),
        in: z.array(ScalarSchema).optional(),
        has: ScalarSchema.optional(),
        filled: z.boolean().optional(),
        matches: RegexSchema.optional(),
    })
    // Without a test it would always be true. minProperties says the same to editors.
    .refine(
        (condition) => Object.keys(condition).length > 1,
        'needs a test: eq ne gt gte lt lte in has filled or matches',
    )
    .meta({ minProperties: 2 });

export type Rule =
    boolean | z.infer<typeof ConditionSchema> | { all: Rule[] } | { any: Rule[] } | { not: Rule };

/** The one rule format: visible, required, disabled, available, validations, next, effects. */
export const RuleSchema: z.ZodType<Rule> = z
    .lazy(() =>
        z.union(
            [
                z.boolean(),
                z.object({ all: z.array(RuleSchema) }).strict(),
                z.object({ any: z.array(RuleSchema) }).strict(),
                z.object({ not: RuleSchema }).strict(),
                ConditionSchema,
            ],
            'not a rule: use true, false, { "all" | "any": [rules] }, { "not": rule } or { "var": "<field>" } with a test (eq ne gt gte lt lte in has filled matches)',
        ),
    )
    .meta({ id: 'Rule' });

// ------------------------------------------------------------------------------------ expressions

export type Expression =
    | string
    | number
    | boolean
    | null
    | { var: string }
    | { add: Expression[] }
    | { sub: Expression[] }
    | { mul: Expression[] }
    | { div: Expression[] }
    | { concat: Expression[] }
    | { round: [Expression, number] }
    | { ageFrom: Expression }
    | { if: [Rule, Expression, Expression] };

/** A value computed from data: defaults, computed fields, effect values, lookup parameters. */
export const ExpressionSchema: z.ZodType<Expression> = z
    .lazy(() =>
        z.union(
            [
                ScalarSchema,
                z.object({ var: z.string() }).strict(),
                z.object({ add: z.array(ExpressionSchema) }).strict(),
                z.object({ sub: z.array(ExpressionSchema) }).strict(),
                z.object({ mul: z.array(ExpressionSchema) }).strict(),
                z.object({ div: z.array(ExpressionSchema) }).strict(),
                z.object({ concat: z.array(ExpressionSchema) }).strict(),
                z.object({ round: z.tuple([ExpressionSchema, z.number()]) }).strict(),
                z.object({ ageFrom: ExpressionSchema }).strict(),
                z.object({ if: z.tuple([RuleSchema, ExpressionSchema, ExpressionSchema]) }).strict(),
            ],
            'not an expression: use a plain value, { "var": "<field>" } or one of add sub mul div concat round ageFrom if',
        ),
    )
    .meta({ id: 'Expression' });
