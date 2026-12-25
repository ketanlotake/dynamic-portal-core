import { z } from 'zod';
import {
    componentCatalogue,
    commonProperties,
    inputProperties,
    choiceProperties,
    type PropertyDefinition,
    type PropertyType,
} from '../component-catalogue.ts';
import {
    ExpressionSchema,
    IdSchema,
    RegexSchema,
    RuleSchema,
    type Expression,
    type Rule,
} from './rule-schema.ts';

/** A shared schema with its own description. `describe` alone would copy the id of its definition. */
const describedRule = (schema: z.ZodType<Rule>, text: string) => schema.optional().describe(text);

// ---------------------------------------------------------------------------------------- effects

/** What happens when a component event fires. `when` makes an effect conditional. */
const EffectSchema = z.union(
    [
        z.object({ set: z.string(), to: ExpressionSchema, when: RuleSchema.optional() }).strict(),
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
    ],
    'not an effect: use { "set": "<field>", "to": value }, { "clear": ["<field>"] } or { "call": "<operation>" }',
);
export type Effect = z.infer<typeof EffectSchema>;

const EventsSchema = z
    .object({ change: z.array(EffectSchema).optional() })
    .strict()
    .meta({ id: 'Events' });

// ------------------------------------------------------------------------------------- components

const ValidationSchema = z
    .object({
        // Must be true, otherwise `message` is shown.
        rule: RuleSchema,
        message: z.string().describe('Shown when `rule` is not true.'),
        field: z
            .string()
            .optional()
            .describe('Field that shows the message. Omitted = message at the top of the screen.'),
        actions: z
            .array(z.string())
            .optional()
            .describe('Only checked for these actions. Omitted = every action that validates.'),
    })
    .strict()
    .meta({ id: 'Validation' });
export type Validation = z.infer<typeof ValidationSchema>;

const OptionSchema = z.object({ value: z.string(), label: z.string() }).strict();
export type Option = z.infer<typeof OptionSchema>;

/** Options loaded from a backend lookup, re-loaded when a parameter value changes. */
const OptionsFromSchema = z
    .object({ lookup: z.string(), params: z.record(z.string(), ExpressionSchema).optional() })
    .strict()
    .meta({ id: 'OptionsFrom' });

/** The schema of each property type in the catalogue. */
const propertyTypeSchemas: Readonly<Record<PropertyType, z.ZodType>> = {
    string: z.string(),
    number: z.number(),
    boolean: z.boolean(),
    regex: RegexSchema,
    rule: RuleSchema,
    expression: ExpressionSchema,
    events: EventsSchema,
    'validation[]': z.array(ValidationSchema),
    'option[]': z.array(OptionSchema),
    optionsFrom: OptionsFromSchema,
    'summaryItem[]': z.array(z.object({ field: z.string(), label: z.string() }).strict()),
};

/** The schema of one catalogue property. */
export const propertySchema = (prop: PropertyDefinition): z.ZodType =>
    prop.oneOf ? z.enum(prop.oneOf) : propertyTypeSchemas[prop.type];

/**
 * A node of the screen tree. `type` picks the renderer (see component-catalogue.ts). Type-specific
 * properties are checked against the catalogue by pnpm check:config. Only the properties that code
 * reads by name are typed here.
 */
export type ComponentConfig = {
    id: string;
    type: string;
    use?: string;
    label?: string;
    visible?: Rule;
    required?: Rule;
    disabled?: Rule;
    default?: Expression;
    value?: Expression;
    on?: z.infer<typeof EventsSchema>;
    validations?: Validation[];
    options?: Option[];
    optionsFrom?: z.infer<typeof OptionsFromSchema>;
    [key: string]: unknown;
};
export type Component = ComponentConfig & { children?: Component[] };

/** Properties that mean the same in every component type that has them, from the catalogue. */
const componentFields = Object.fromEntries(
    Object.entries({ ...commonProperties, ...inputProperties, ...choiceProperties })
        .filter(([key]) => key !== 'id' && key !== 'type')
        .map(([key, prop]) => [key, propertySchema(prop)]),
);

/** Id of a component; for an input also its data key. */
export const componentIdPattern = /^[A-Za-z][\w-]*$/;

export const ComponentSchema: z.ZodType<Component> = z
    .lazy(() =>
        z
            .object({
                /** Optional with `use`: then the shared section's id. */
                id: z.string().regex(componentIdPattern, 'ids are letters, digits, _ or -').optional(),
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
const isFixedProperty = (key: string) => ['id', 'use', 'children', 'parentId', 'childIds'].includes(key);

/**
 * Properties a patch may change, with each way they are specified (types may use one name differently).
 * A patch does not name the type; check:config checks the result against its type.
 */
export const patchableProperties = new Map<string, PropertyDefinition[]>();
for (const props of [
    commonProperties,
    inputProperties,
    ...Object.values(componentCatalogue).map((spec) => spec.props),
])
    for (const [key, prop] of Object.entries<PropertyDefinition>(props))
        if (key !== 'id' && key !== 'type')
            patchableProperties.set(key, [...new Set([...(patchableProperties.get(key) ?? []), prop])]);

/** New property values of one component. `null` removes the property. */
const PatchSchema = z
    .strictObject(
        {
            type: z.string().min(1),
            ...Object.fromEntries(
                [...patchableProperties].map(([key, specs]) => [
                    key,
                    (specs.length > 1
                        ? z.union(specs.map(propertySchema))
                        : propertySchema(specs[0]!)
                    ).nullable(),
                ]),
            ),
        },
        {
            error: (issue) => {
                const fixed = issue.code === 'unrecognized_keys' ? issue.keys.filter(isFixedProperty) : [];
                return fixed.length
                    ? `a patch cannot change "${fixed.join('", "')}"; use add / remove`
                    : undefined;
            },
        },
    )
    .partial();

// ---------------------------------------------------------------------------------------- actions

/** First entry whose `when` matches wins. `@back` = previous screen of the instance. */
const NextSchema = z.array(z.object({ when: RuleSchema.optional(), to: z.string() }).strict());

const actionFields = {
    label: z.string().describe('Text of the button.'),
    kind: z
        .enum(['submit', 'reset'])
        .describe('submit (default): goes to the server. reset: clears the form in the browser only.'),
    validate: z.boolean().describe('Check fields and screen validations before running. Default false.'),
    operation: z
        .string()
        .describe(
            'Backend operation (Spring bean name) run before saving; what it returns is saved too, e.g. illustration.calculate.',
        ),
    confirm: z.object({ title: z.string(), text: z.string() }).strict().describe('Ask before running.'),
    next: NextSchema.describe(
        'Next screen: the first entry whose `when` matches. "@back" = previous screen. Empty = stay.',
    ),
    fresh: z
        .boolean()
        .describe('Start new work on the next screen instead of continuing this one. Default false.'),
    final: z
        .boolean()
        .describe('Finishes the work: its data is locked and only the next screen still shows it.'),
    variant: z.enum(['contained', 'outlined', 'text']).describe('Look of the button. Default contained.'),
    visible: describedRule(RuleSchema, 'Shown only when the rule is true. Default: shown.'),
    disabled: describedRule(RuleSchema, 'Cannot be used while the rule is true.'),
    description: z.string().describe('Why it exists, for people and AI. Not shown to users.'),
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
    .object({ ...actionFields, remove: z.boolean().describe('true removes the action.') })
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
        id: IdSchema,
        steps: z.array(z.object({ label: z.string(), screens: z.array(z.string()).min(1) }).strict()).min(2),
    })
    .strict();
export type Flow = z.infer<typeof FlowSchema>;

export const ScreenSchema = z
    .object({
        id: IdSchema.describe('Same as the folder name.'),
        code: z
            .string()
            .regex(/^[A-Z]\d{3}$/, 'a code is a capital letter and three digits, e.g. A100')
            .optional()
            .describe('Business screen number, e.g. A100. Unique; shown under the title.'),
        title: z.string().describe('Title shown to users.'),
        subtitle: z.string().optional().describe('Line under the title, shown to users.'),
        layout: z
            .enum(['standard', 'focused'])
            .default('standard')
            .describe(
                'standard: header with the menu. focused: slim header without the menu, for a task such as a multi-screen form.',
            ),
        flow: z
            .string()
            .optional()
            .describe(
                'Flow this screen belongs to (config/flows/<flow>.json); its steps become the progress bar.',
            ),
        progress: ProgressSchema.optional().describe('Filled from `flow`; do not write it by hand.'),
        level: z
            .enum(['product', 'tenant'])
            .default('product')
            .describe(
                'product: opened at /<tenant>/<product>/<screen>. tenant: opened at /<tenant>, before a product is chosen (e.g. product selection).',
            ),
        description: z
            .string()
            .optional()
            .describe('Purpose in a sentence, for people and AI. Not shown to users.'),
        available: RuleSchema.default(true).describe(
            'Whether the screen exists for this tenant / product. Default true.',
        ),
        needsInstance: z
            .boolean()
            .default(false)
            .describe(
                'Needs data from earlier screens: opened only when the work has reached it through an action.',
            ),
        components: z.array(ComponentSchema).describe('What the screen shows, in order.'),
        actions: z.array(ActionSchema).default([]).describe('Buttons under the form, in order.'),
        validations: z.array(ValidationSchema).default([]).describe('Cross-field checks.'),
    })
    .strict();
export type Screen = z.infer<typeof ScreenSchema>;

/** Change of one screen for one scope. The file name is the scope. */
export const OverrideSchema = z
    .object({
        description: z.string().describe('What this scope does differently and why.'),
        title: z.string().describe('Replaces the title.'),
        available: describedRule(RuleSchema, 'Replaces whether the screen exists.'),
        patch: z
            .record(z.string(), PatchSchema)
            .describe(
                'Changes properties of components by id. A value replaces the old one completely, lists too; null removes the property.',
            ),
        add: z
            .array(
                z
                    .object({
                        into: z
                            .string()
                            .optional()
                            .describe('Id of the section or group. Omitted = top level.'),
                        after: z
                            .string()
                            .optional()
                            .describe('Id of the component before it, in the same section. Omitted = last.'),
                        component: ComponentSchema,
                    })
                    .strict(),
            )
            .describe('Adds components.'),
        remove: z.array(z.string()).describe('Removes components, with everything inside them, by id.'),
        actions: z
            .record(z.string(), ActionChangeSchema)
            .describe(
                'Changes actions by id; an unknown id with a label adds a new action; "remove": true removes one.',
            ),
        validations: z
            .array(ValidationSchema)
            .describe('Added to the cross-field checks the screen already has.'),
    })
    .partial()
    .strict();
export type Override = z.infer<typeof OverrideSchema>;
