import { z } from 'zod';

/**
 * The configuration language. Every JSON file under config/ is checked against these schemas,
 * and JSON Schemas for editors and AI agents are generated from them (pnpm generate).
 */

// ------------------------------------------------------------------------------------------ rules

const Scalar = z.union([z.string(), z.number(), z.boolean(), z.null()]);

/** A test on one value. `var` reads form data or context ($tenant, $tenants, $product, $role). */
const Condition = z
    .object({
        var: z.string().min(1),
        eq: Scalar.optional(),
        ne: Scalar.optional(),
        gt: z.number().optional(),
        gte: z.number().optional(),
        lt: z.number().optional(),
        lte: z.number().optional(),
        in: z.array(Scalar).optional(),
        has: Scalar.optional(),
        filled: z.boolean().optional(),
        matches: z.string().optional(),
    })
    .strict();

export type Rule = boolean | z.infer<typeof Condition> | { all: Rule[] } | { any: Rule[] } | { not: Rule };

/** The one rule format: visible, required, disabled, available, validations, next, effects. */
export const RuleSchema: z.ZodType<Rule> = z
    .lazy(() =>
        z.union([
            z.boolean(),
            z.object({ all: z.array(RuleSchema) }).strict(),
            z.object({ any: z.array(RuleSchema) }).strict(),
            z.object({ not: RuleSchema }).strict(),
            Condition,
        ]),
    )
    .meta({ id: 'Rule' });

// ------------------------------------------------------------------------------------ expressions

export type Expr =
    | string
    | number
    | boolean
    | null
    | { var: string }
    | { add: Expr[] }
    | { sub: Expr[] }
    | { mul: Expr[] }
    | { div: Expr[] }
    | { concat: Expr[] }
    | { round: [Expr, number] }
    | { ageFrom: Expr }
    | { if: [Rule, Expr, Expr] };

/** A value computed from data: defaults, computed fields, effect values, lookup parameters. */
export const ExprSchema: z.ZodType<Expr> = z
    .lazy(() =>
        z.union([
            Scalar,
            z.object({ var: z.string() }).strict(),
            z.object({ add: z.array(ExprSchema) }).strict(),
            z.object({ sub: z.array(ExprSchema) }).strict(),
            z.object({ mul: z.array(ExprSchema) }).strict(),
            z.object({ div: z.array(ExprSchema) }).strict(),
            z.object({ concat: z.array(ExprSchema) }).strict(),
            z.object({ round: z.tuple([ExprSchema, z.number()]) }).strict(),
            z.object({ ageFrom: ExprSchema }).strict(),
            z.object({ if: z.tuple([RuleSchema, ExprSchema, ExprSchema]) }).strict(),
        ]),
    )
    .meta({ id: 'Expression' });

// ---------------------------------------------------------------------------------------- effects

/** What happens when a component event fires. `when` makes an effect conditional. */
export const EffectSchema = z.union([
    z.object({ set: z.string(), to: ExprSchema, when: RuleSchema.optional() }).strict(),
    z.object({ clear: z.array(z.string()), when: RuleSchema.optional() }).strict(),
    /** Runs a backend operation; returned values are written into the form. */
    z.object({ call: z.string(), when: RuleSchema.optional() }).strict(),
]);
export type Effect = z.infer<typeof EffectSchema>;

export const EventsSchema = z
    .object({ change: z.array(EffectSchema).optional() })
    .strict()
    .meta({ id: 'Events' });

// ------------------------------------------------------------------------------------- components

export const ValidationSchema = z
    .object({
        /** Must be true, otherwise `message` is shown. */
        rule: RuleSchema,
        message: z.string(),
        /** Field that shows the message. Omitted = message at the top of the screen. */
        field: z.string().optional(),
        /** Only checked for these actions. Omitted = every action that validates. */
        actions: z.array(z.string()).optional(),
    })
    .strict()
    .meta({ id: 'Validation' });
export type Validation = z.infer<typeof ValidationSchema>;

export const OptionSchema = z.object({ value: z.string(), label: z.string() }).strict();
export type Option = z.infer<typeof OptionSchema>;

/** Options loaded from a backend lookup, re-loaded when a parameter value changes. */
export const OptionsFromSchema = z
    .object({ lookup: z.string(), params: z.record(z.string(), ExprSchema).optional() })
    .strict()
    .meta({ id: 'OptionsFrom' });

/**
 * A node of the screen tree. `type` picks the renderer (see catalogue.ts). Type-specific
 * properties are checked against the catalogue by pnpm check:config.
 */
export type Component = {
    id: string;
    type: string;
    label?: string;
    visible?: Rule;
    required?: Rule;
    disabled?: Rule;
    default?: Expr;
    value?: Expr;
    on?: z.infer<typeof EventsSchema>;
    validations?: Validation[];
    options?: Option[];
    optionsFrom?: z.infer<typeof OptionsFromSchema>;
    children?: Component[];
    [key: string]: unknown;
};

export const ComponentSchema: z.ZodType<Component> = z
    .lazy(() =>
        z
            .object({
                /** Optional with `use`: then the shared section's id. */
                id: z
                    .string()
                    .regex(/^[A-Za-z][\w-]*$/, 'ids are letters, digits, _ or -')
                    .optional(),
                /** Omitted when `use` names a shared section. */
                type: z.string().min(1).optional(),
                /** A shared section from config/sections/<use>.json; other keys here replace its own. */
                use: z.string().optional(),
                label: z.string().optional(),
                visible: RuleSchema.optional(),
                required: RuleSchema.optional(),
                disabled: RuleSchema.optional(),
                default: ExprSchema.optional(),
                value: ExprSchema.optional(),
                on: EventsSchema.optional(),
                validations: z.array(ValidationSchema).optional(),
                options: z.array(OptionSchema).optional(),
                optionsFrom: OptionsFromSchema.optional(),
                children: z.array(ComponentSchema).optional(),
            })
            .catchall(z.unknown())
            .refine((c) => !!c.type !== !!c.use, 'give either "type" or "use"')
            .refine((c) => !!c.id || !!c.use, 'a component needs an "id"'),
    )
    .meta({ id: 'Component' }) as z.ZodType<Component>;

// ---------------------------------------------------------------------------------------- actions

/** First entry whose `when` matches wins. `@back` = previous screen of the instance. */
export const NextSchema = z.array(z.object({ when: RuleSchema.optional(), to: z.string() }).strict());

const actionFields = {
    label: z.string(),
    /** submit: goes to the server. reset: clears the form in the browser only. */
    kind: z.enum(['submit', 'reset']),
    /** Check fields and screen validations before running. */
    validate: z.boolean(),
    /** Backend operation run after saving (e.g. illustration.calculate). */
    operation: z.string(),
    /** Ask before running. */
    confirm: z.object({ title: z.string(), text: z.string() }).strict(),
    next: NextSchema,
    /** Start a new instance on the next screen instead of continuing this one. */
    fresh: z.boolean(),
    variant: z.enum(['contained', 'outlined', 'text']),
    visible: RuleSchema,
    disabled: RuleSchema,
    description: z.string(),
};

export const ActionSchema = z
    .object({
        id: z.string().regex(/^[a-z][\w-]*$/),
        ...actionFields,
        kind: actionFields.kind.default('submit'),
        validate: actionFields.validate.default(false),
        next: actionFields.next.default([]),
        fresh: actionFields.fresh.default(false),
        variant: actionFields.variant.default('contained'),
        operation: actionFields.operation.optional(),
        confirm: actionFields.confirm.optional(),
        visible: actionFields.visible.optional(),
        disabled: actionFields.disabled.optional(),
        description: actionFields.description.optional(),
    })
    .strict();
export type Action = z.infer<typeof ActionSchema>;

const ActionChangeSchema = z
    .object({ ...actionFields, remove: z.boolean() })
    .partial()
    .strict();

// ----------------------------------------------------------------------------------------- screen

/**
 * One menu entry: config/menu.json. The menu is built from this file alone (no screen is read).
 * `when` sees $tenant $tenants $product $role $permissions; pnpm check:config fails when an entry
 * is shown where its screen is not available or not allowed for the role.
 */
export const MenuEntrySchema = z
    .object({
        screen: z.string(),
        label: z.string(),
        order: z.number().default(100),
        group: z.string().optional(),
        /** Start new work instead of continuing the one in progress (like an action's `fresh`). */
        fresh: z.boolean().default(false),
        when: RuleSchema.default(true),
    })
    .strict()
    .meta({ id: 'MenuEntry' });
export type MenuEntry = z.infer<typeof MenuEntrySchema>;
export const MenuFileSchema = z.array(MenuEntrySchema);

/** Steps shown under the screen title and the current one (1-based). Display only. */
export const ProgressSchema = z
    .object({ steps: z.array(z.string()).min(2), current: z.number().int().min(1) })
    .strict();
export type Progress = z.infer<typeof ProgressSchema>;

/**
 * A flow: the steps of a multi-screen task, for the progress bar only. It does not decide the
 * next screen; actions' `next` rules still do.
 */
export const FlowSchema = z
    .object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        steps: z.array(z.object({ label: z.string(), screens: z.array(z.string()).min(1) }).strict()).min(2),
    })
    .strict();
export type Flow = z.infer<typeof FlowSchema>;

export const ScreenSchema = z
    .object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        /** Business screen number, e.g. A100. Unique; shown under the title. */
        code: z
            .string()
            .regex(/^[A-Z]\d{3}$/)
            .optional(),
        title: z.string(),
        /** Line under the title, shown to users. */
        subtitle: z.string().optional(),
        /**
         * standard: header with the menu. focused: slim header without the menu, for a task such
         * as a multi-screen form.
         */
        layout: z.enum(['standard', 'focused']).default('standard'),
        /** Flow this screen belongs to (config/flows/<flow>.json); its steps become the progress bar. */
        flow: z.string().optional(),
        /** Filled from `flow` when the screen is resolved; not written by hand. */
        progress: ProgressSchema.optional(),
        /**
         * product: opened at /<tenant>/<product>/<screen> (default).
         * tenant: opened at /<tenant>, before a product is chosen (e.g. product selection).
         */
        level: z.enum(['product', 'tenant']).default('product'),
        /** Purpose in a sentence. For people and AI; not shown. */
        description: z.string().optional(),
        /** Permission needed to open the screen and run its actions. */
        permission: z.string(),
        /** Whether the screen exists for this tenant / product / role. */
        available: RuleSchema.default(true),
        /** Needs data from earlier screens: opened only with an instance. */
        needsInstance: z.boolean().default(false),
        components: z.array(ComponentSchema),
        actions: z.array(ActionSchema).default([]),
        /** Cross-field checks. */
        validations: z.array(ValidationSchema).default([]),
    })
    .strict();
export type Screen = z.infer<typeof ScreenSchema>;

/** Change of one screen for one scope. The file name is the scope. */
export const OverrideSchema = z
    .object({
        description: z.string(),
        title: z.string(),
        permission: z.string(),
        available: RuleSchema,
        /** Changes properties of components by id. */
        patch: z.record(z.string(), z.record(z.string(), z.unknown())),
        /** Adds components inside `into` (or at the root), after `after` (or at the end). */
        add: z.array(
            z
                .object({
                    into: z.string().optional(),
                    after: z.string().optional(),
                    component: ComponentSchema,
                })
                .strict(),
        ),
        /** Removes components by id. */
        remove: z.array(z.string()),
        /** Changes actions by id; an unknown id adds a new action; `remove: true` removes. */
        actions: z.record(z.string(), ActionChangeSchema),
        /** Adds cross-field checks. */
        validations: z.array(ValidationSchema),
    })
    .partial()
    .strict();
export type Override = z.infer<typeof OverrideSchema>;

// --------------------------------------------------------------------- tenants, products, roles

export const BrandSchema = z
    .object({
        name: z.string(),
        primary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        secondary: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        radius: z.number().min(0).max(24),
        logoText: z.string(),
        /** Page background, card surface, text, secondary text and line colours. */
        background: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        surface: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        text: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        mutedText: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        border: z.string().regex(/^#[0-9a-fA-F]{6}$/),
        fontFamily: z.string(),
    })
    .partial()
    .strict();
export type Brand = z.infer<typeof BrandSchema>;

/** One file per tenant. `parent` makes it a sub-tenant that inherits brand and products. */
export const TenantSchema = z
    .object({
        id: z.string().regex(/^[a-z][a-z0-9-]*$/),
        parent: z.string().optional(),
        description: z.string().optional(),
        brand: BrandSchema.default({}),
        /** Tenant-level screen opened at /<tenant>. Omitted on a sub-tenant = same as its parent. */
        home: z.string().optional(),
    })
    .strict();
export type Tenant = z.infer<typeof TenantSchema>;

const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'dates are YYYY-MM-DD');

/**
 * What one tenant sells: config/offerings/<tenant>.json. A sub-tenant without its own file sells
 * what its nearest parent sells; with its own file it replaces that list.
 */
export const OfferingSchema = z
    .object({
        tenant: z.string().regex(/^[a-z][a-z0-9-]*$/),
        description: z.string().optional(),
        /** In display order (A100 shows them in this order). */
        products: z
            .array(
                z
                    .object({
                        product: z.string(),
                        /** Tenant's own name / description for the product; default = the product's. */
                        name: z.string().optional(),
                        description: z.string().optional(),
                        /** Sold from / until this date (inclusive). Outside it the product is not offered. */
                        from: IsoDate.optional(),
                        until: IsoDate.optional(),
                    })
                    .strict(),
            )
            .min(1),
    })
    .strict();
export type Offering = z.infer<typeof OfferingSchema>;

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
export const RolesFileSchema = z.array(RoleSchema);
