import { z } from 'zod';

/**
 * Every piece of configuration is plain JSON checked by these schemas. The same shapes are used
 * when a definition is read from files today or from a database / config server later.
 */

/** Requirement ids (requirements/stories/US-xxx.md) that a piece of config implements. */
export const StoriesSchema = z.array(z.string().regex(/^US-\d{3,}$/, 'story ids look like US-001'));

// ---------------------------------------------------------------- rules

/** A value read by a rule: a form field (`age`) or a context value (`$tenant`, `$product`, `$tenants`, `$role`). */
const Var = z.string().min(1);
const Scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** Condition on one value. Exactly one operator besides `var` is expected. */
const Condition = z
    .object({
        var: Var,
        eq: Scalar.optional(),
        ne: Scalar.optional(),
        gt: z.number().optional(),
        gte: z.number().optional(),
        lt: z.number().optional(),
        lte: z.number().optional(),
        in: z.array(Scalar).optional(),
        has: Scalar.optional(),
        filled: z.boolean().optional(),
    })
    .strict();

export type Rule =
    | boolean
    | z.infer<typeof Condition>
    | { all: Rule[] }
    | { any: Rule[] }
    | { not: Rule };

/** One rule format for visibility, required, availability and next-screen decisions. */
export const RuleSchema: z.ZodType<Rule> = z.lazy(() =>
    z.union([
        z.boolean(),
        z.object({ all: z.array(RuleSchema) }).strict(),
        z.object({ any: z.array(RuleSchema) }).strict(),
        z.object({ not: RuleSchema }).strict(),
        Condition,
    ]),
);

// ---------------------------------------------------------------- components

const Option = z.object({ value: z.string(), label: z.string() }).strict();

/**
 * A component is a node in the screen tree. `type` picks the renderer from the component
 * registry; every other property is passed through, so a new component type needs no schema change.
 */
export type Component = {
    id: string;
    type: string;
    label?: string;
    visible?: Rule;
    required?: Rule;
    disabled?: Rule;
    children?: Component[];
    [key: string]: unknown;
};

export const ComponentSchema: z.ZodType<Component> = z.lazy(() =>
    z
        .object({
            id: z.string().regex(/^[A-Za-z][\w-]*$/, 'ids are letters, digits, _ or -'),
            type: z.string().min(1),
            label: z.string().optional(),
            visible: RuleSchema.optional(),
            required: RuleSchema.optional(),
            disabled: RuleSchema.optional(),
            options: z.array(Option).optional(),
            children: z.array(ComponentSchema).optional(),
        })
        .catchall(z.unknown()),
) as z.ZodType<Component>;

// ---------------------------------------------------------------- actions

/** First matching `when` wins. A rule without `when` always matches. */
export const NextSchema = z.array(z.object({ when: RuleSchema.optional(), to: z.string() }).strict());

export const ActionSchema = z
    .object({
        id: z.string(),
        label: z.string(),
        /** Validate the visible fields of the screen before running the action. */
        validate: z.boolean().default(false),
        /** Named server handler (see src/server/handlers.ts) run after validation. */
        handler: z.string().optional(),
        /** Where to go next. No entry means stay on the screen. */
        next: NextSchema.default([]),
        variant: z.enum(['contained', 'outlined', 'text']).default('contained'),
        visible: RuleSchema.optional(),
        stories: StoriesSchema.optional(),
        description: z.string().optional(),
    })
    .strict();
export type Action = z.infer<typeof ActionSchema>;

/** An action change inside an override: only the keys it sets, or `remove: true`. */
const ActionPatchSchema = z
    .object({
        label: z.string(),
        validate: z.boolean(),
        handler: z.string(),
        next: NextSchema,
        variant: z.enum(['contained', 'outlined', 'text']),
        visible: RuleSchema,
        stories: StoriesSchema,
        description: z.string(),
        remove: z.boolean(),
    })
    .partial()
    .strict();

// ---------------------------------------------------------------- screen

export const ScreenSchema = z
    .object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        title: z.string(),
        /** What the screen is for, in one or two sentences. For people and AI; not shown. */
        description: z.string().optional(),
        stories: StoriesSchema.optional(),
        /** Permission needed to open the screen and run its actions. */
        permission: z.string(),
        /** Whether the screen exists for this tenant/product. */
        available: RuleSchema.default(true),
        /** Shown in the menu when present. */
        menu: z.object({ label: z.string(), order: z.number().default(100) }).strict().optional(),
        /** True when the screen needs an instance (data from earlier screens). */
        needsInstance: z.boolean().default(false),
        components: z.array(ComponentSchema),
        actions: z.array(ActionSchema).default([]),
    })
    .strict();
export type Screen = z.infer<typeof ScreenSchema>;

/**
 * An override changes a screen for one scope. File name = scope:
 * `life`, `alpha`, `alpha.life`, `alpha-01`, `alpha-01.life`.
 */
export const OverrideSchema = z
    .object({
        /** Why this scope differs. For people and AI; not shown. */
        description: z.string().optional(),
        stories: StoriesSchema.optional(),
        title: z.string().optional(),
        permission: z.string().optional(),
        available: RuleSchema.optional(),
        menu: ScreenSchema.shape.menu.nullable(),
        /** Change properties of existing components by id. */
        patch: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
        /** Add components inside a parent (or at the root), optionally after a sibling. */
        add: z
            .array(
                z
                    .object({
                        into: z.string().optional(),
                        after: z.string().optional(),
                        component: ComponentSchema,
                    })
                    .strict(),
            )
            .optional(),
        /** Remove components by id. */
        remove: z.array(z.string()).optional(),
        /** Change actions by id; unknown ids are added. */
        actions: z.record(z.string(), ActionPatchSchema).optional(),
    })
    .partial()
    .strict();
export type Override = z.infer<typeof OverrideSchema>;

// ---------------------------------------------------------------- tenants, products, roles

export const BrandSchema = z
    .object({
        name: z.string(),
        primary: z.string(),
        secondary: z.string(),
        radius: z.number(),
        logoText: z.string(),
    })
    .partial()
    .strict();
export type Brand = z.infer<typeof BrandSchema>;

/** A tenant with `parent` is a sub-tenant: it inherits brand and products from the parent. */
export const TenantSchema = z
    .object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        parent: z.string().optional(),
        description: z.string().optional(),
        brand: BrandSchema.default({}),
        /** Product ids. Omitted on a sub-tenant = same as parent. */
        products: z.array(z.string()).optional(),
    })
    .strict();
export type Tenant = z.infer<typeof TenantSchema>;

export const ProductSchema = z
    .object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        name: z.string(),
        description: z.string().optional(),
        /** Screen opened when the product is chosen. */
        home: z.string(),
    })
    .strict();
export type Product = z.infer<typeof ProductSchema>;

export const RoleSchema = z
    .object({ id: z.string(), name: z.string(), permissions: z.array(z.string()) })
    .strict();
export type Role = z.infer<typeof RoleSchema>;

export const TenantsFile = z.array(TenantSchema);
export const ProductsFile = z.array(ProductSchema);
export const RolesFile = z.array(RoleSchema);
