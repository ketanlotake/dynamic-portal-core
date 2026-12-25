import { z } from 'zod';
import { commonProps, inputProps, optionProps, type PropSpec, type PropType } from '../catalogue.ts';
import { ExprSchema, Id, Regex, RuleSchema, type Expr, type Rule } from './rules.ts';

// ---------------------------------------------------------------------------------------- effects

/** What happens when a component event fires. `when` makes an effect conditional. */
const EffectSchema = z.union([
    z.object({ set: z.string(), to: ExprSchema, when: RuleSchema.optional() }).strict(),
    z.object({ clear: z.array(z.string()), when: RuleSchema.optional() }).strict(),
    /**
     * Runs a backend operation; returned values fill inputs of this screen (other values are not saved).
     * `fills` names the disabled inputs it may fill too. `sends` names the only inputs the operation
     * gets; omitted = everything entered so far.
     */
    z
        .object({
            call: z.string(),
            sends: z.array(z.string()).optional(),
            fills: z.array(z.string()).optional(),
            when: RuleSchema.optional(),
        })
        .strict(),
]);
export type Effect = z.infer<typeof EffectSchema>;

const EventsSchema = z
    .object({ change: z.array(EffectSchema).optional() })
    .strict()
    .meta({ id: 'Events' });

// ------------------------------------------------------------------------------------- components

const ValidationSchema = z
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

const OptionSchema = z.object({ value: z.string(), label: z.string() }).strict();
export type Option = z.infer<typeof OptionSchema>;

/** Options loaded from a backend lookup, re-loaded when a parameter value changes. */
const OptionsFromSchema = z
    .object({ lookup: z.string(), params: z.record(z.string(), ExprSchema).optional() })
    .strict()
    .meta({ id: 'OptionsFrom' });

/** The schema of each property type in the catalogue. */
const propTypes: Readonly<Record<PropType, z.ZodType>> = {
    string: z.string(),
    number: z.number(),
    boolean: z.boolean(),
    regex: Regex,
    rule: RuleSchema,
    expression: ExprSchema,
    events: EventsSchema,
    'validation[]': z.array(ValidationSchema),
    'option[]': z.array(OptionSchema),
    optionsFrom: OptionsFromSchema,
    'summaryItem[]': z.array(z.object({ field: z.string(), label: z.string() }).strict()),
};

/** The schema of one catalogue property. */
export const propSchema = (prop: PropSpec): z.ZodType =>
    prop.oneOf ? z.enum(prop.oneOf) : propTypes[prop.type];

/**
 * A node of the screen tree. `type` picks the renderer (see catalogue.ts). Type-specific
 * properties are checked against the catalogue by pnpm check:config. Only the properties that code
 * reads by name are typed here.
 */
export type ComponentProps = {
    id: string;
    type: string;
    use?: string;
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
    [key: string]: unknown;
};
export type Component = ComponentProps & { children?: Component[] };

/** Properties that mean the same in every component type that has them, from the catalogue. */
const componentFields = Object.fromEntries(
    Object.entries({ ...commonProps, ...inputProps, ...optionProps })
        .filter(([key]) => key !== 'id' && key !== 'type')
        .map(([key, prop]) => [key, propSchema(prop)]),
);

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
                ...z.object(componentFields).partial().shape,
                children: z.array(ComponentSchema).optional(),
            })
            .catchall(z.unknown())
            .refine((c) => !!c.type !== !!c.use, 'give either "type" or "use"')
            .refine((c) => !!c.id || !!c.use, 'a component needs an "id"'),
    )
    .meta({ id: 'Component' }) as z.ZodType<Component>;

/** Where a component is in the screen and which one it is; a patch cannot change these. */
const fixedKeys = ['id', 'use', 'children', 'parentId', 'childIds'];

/** New property values of one component. `null` removes the property. */
const PatchSchema = z
    .object({
        type: z.string().min(1),
        ...Object.fromEntries(Object.entries(componentFields).map(([k, field]) => [k, field.nullable()])),
    })
    .partial()
    .catchall(z.unknown())
    .superRefine((patch, context) => {
        for (const key of fixedKeys)
            if (key in patch)
                context.addIssue({
                    code: 'custom',
                    path: [key],
                    message: `a patch cannot change "${key}"; use add / remove`,
                });
    });

// ---------------------------------------------------------------------------------------- actions

/** First entry whose `when` matches wins. `@back` = previous screen of the instance. */
const NextSchema = z.array(z.object({ when: RuleSchema.optional(), to: z.string() }).strict());

const actionFields = {
    label: z.string(),
    /** submit: goes to the server. reset: clears the form in the browser only. */
    kind: z.enum(['submit', 'reset']),
    /** Check fields and screen validations before running. */
    validate: z.boolean(),
    /** Backend operation run before saving; what it returns is saved too (e.g. illustration.calculate). */
    operation: z.string(),
    /** Ask before running. */
    confirm: z.object({ title: z.string(), text: z.string() }).strict(),
    next: NextSchema,
    /** Start a new instance on the next screen instead of continuing this one. */
    fresh: z.boolean(),
    /** Finishes the work: its data is locked and only the next screen still shows it. */
    final: z.boolean(),
    variant: z.enum(['contained', 'outlined', 'text']),
    visible: RuleSchema,
    disabled: RuleSchema,
    description: z.string(),
};

export const ActionSchema = z
    .object({
        id: z.string().regex(/^[a-z][\w-]*$/),
        ...z.object(actionFields).partial().shape,
        label: actionFields.label,
        kind: actionFields.kind.default('submit'),
        validate: actionFields.validate.default(false),
        next: actionFields.next.default([]),
        fresh: actionFields.fresh.default(false),
        final: actionFields.final.default(false),
        variant: actionFields.variant.default('contained'),
    })
    .strict();
export type Action = z.infer<typeof ActionSchema>;

const ActionChangeSchema = z
    .object({ ...actionFields, remove: z.boolean() })
    .partial()
    .strict();

// ----------------------------------------------------------------------------------------- screen

/** Steps shown under the screen title and the current one (1-based). Display only. */
const ProgressSchema = z
    .object({ steps: z.array(z.string()).min(2), current: z.number().int().min(1) })
    .strict();

/**
 * A flow: the steps of a multi-screen task, for the progress bar only. It does not decide the
 * next screen; actions' `next` rules still do.
 */
export const FlowSchema = z
    .object({
        id: Id,
        steps: z.array(z.object({ label: z.string(), screens: z.array(z.string()).min(1) }).strict()).min(2),
    })
    .strict();
export type Flow = z.infer<typeof FlowSchema>;

export const ScreenSchema = z
    .object({
        id: Id,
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
        /** Filled from `flow` when the page is opened; not written by hand. */
        progress: ProgressSchema.optional(),
        /**
         * product: opened at /<tenant>/<product>/<screen> (default).
         * tenant: opened at /<tenant>, before a product is chosen (e.g. product selection).
         */
        level: z.enum(['product', 'tenant']).default('product'),
        /** Purpose in a sentence. For people and AI; not shown. */
        description: z.string().optional(),
        /** Whether the screen exists for this tenant / product. */
        available: RuleSchema.default(true),
        /** Needs data from earlier screens: opened only when the work has reached it through an action. */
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
        available: RuleSchema,
        /** Changes properties of components by id; `null` removes a property. */
        patch: z.record(z.string(), PatchSchema),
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

