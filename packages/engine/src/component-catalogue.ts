/**
 * The component catalogue: every component type a screen may use, what it is for and its
 * properties. This is the only list of properties: the schemas that check config files, the JSON
 * Schemas for editors, docs/catalogue.md and `pnpm check:config` all follow it. It is plain data,
 * without zod, because the browser loads it too.
 *
 * To add a type: one entry here, one renderer in packages/ui/src/componentRegistry.tsx and, for an input,
 * one validator in input-validation.ts. TypeScript fails until all of them exist.
 */
export type PropertyDefinition = Readonly<
    { description: string; required?: boolean } & (
        { type: PropertyType; oneOf?: undefined } | { type?: undefined; oneOf: readonly string[] }
    )
>;

/** What a property holds. schema/screen-schema.ts has the schema of each (`propertyTypeSchemas`). */
export type PropertyType =
    | 'string'
    | 'number'
    | 'boolean'
    | 'regex'
    | 'rule'
    | 'expression'
    | 'events'
    | 'validation[]'
    | 'option[]'
    | 'optionsFrom'
    | 'summaryItem[]';

export type ComponentDefinition = Readonly<{
    kind: 'input' | 'layout' | 'display';
    description: string;
    children?: boolean;
    props: Readonly<Record<string, PropertyDefinition>>;
}>;

/** Properties every component accepts. */
export const commonProperties = {
    id: {
        type: 'string',
        description: 'Unique id in the screen. For inputs it is also the data key.',
        required: true,
    },
    type: { type: 'string', description: 'Component type from this catalogue.', required: true },
    label: { type: 'string', description: 'Visible label or title.' },
    visible: {
        type: 'rule',
        description: 'Shown only when the rule is true. A hidden input counts as empty. Default: shown.',
    },
    width: {
        oneOf: ['full', 'half', 'third', 'quarter'],
        description: 'Share of the row on wide screens. Phones always use the full row.',
    },
    description: { type: 'string', description: 'Why it exists, for people and AI. Not shown to users.' },
} as const satisfies Record<string, PropertyDefinition>;

/** Extra properties every input accepts. */
export const inputProperties = {
    required: { type: 'rule', description: 'Must be filled when the rule is true. `true` = always.' },
    disabled: {
        type: 'rule',
        description:
            'When the rule is true the field cannot be edited, is skipped by validation and keeps its saved or default value. An effect can still fill it: `set`, or a `call` that names it in `fills`.',
    },
    help: { type: 'string', description: 'Hint under the field.' },
    placeholder: { type: 'string', description: 'Placeholder text.' },
    default: { type: 'expression', description: 'Starting value when the instance has none.' },
    value: {
        type: 'expression',
        description: 'Computed value; the field becomes read-only and follows its inputs.',
    },
    on: {
        type: 'events',
        description: 'Effects on events: { "change": [ { "set" | "clear" | "call" … } ] }.',
    },
    validations: {
        type: 'validation[]',
        description: 'Extra checks: [{ "rule": …, "message": "…" }]; rule must be true.',
    },
} as const satisfies Record<string, PropertyDefinition>;

const textProperties = {
    maxLength: { type: 'number', description: 'Maximum number of characters.' },
    pattern: { type: 'regex', description: 'Regular expression the value must match.' },
    patternMessage: { type: 'string', description: 'Error shown when `pattern` does not match.' },
} as const;

/** Extra properties of inputs with choices. */
export const choiceProperties = {
    options: {
        type: 'option[]',
        description: 'Fixed choices: [{ "value": "…", "label": "…" }]. Use this or optionsFrom.',
    },
    optionsFrom: {
        type: 'optionsFrom',
        description:
            'Choices from a backend lookup: { "lookup": "plans", "params": { "product": { "var": "$product" } } }. Reloads when a parameter changes.',
    },
    keepLabel: {
        type: 'boolean',
        description: 'Also save the chosen option label as "<id>Label", e.g. for a summary.',
    },
} as const;

const textTemplate = '`{{field}}` is replaced by a value: form data, saved data, or $tenant / $product.';

export const componentCatalogue = {
    // ---------------------------------------------------------------- layout
    section: {
        kind: 'layout',
        description: 'A titled card that groups components in a responsive grid.',
        children: true,
        props: {
            icon: {
                oneOf: ['person', 'mail', 'shield', 'check'],
                description: 'Icon before the title.',
            },
            collapsible: { type: 'boolean', description: 'The title opens and closes the card.' },
            variant: {
                oneOf: ['plain', 'highlight'],
                description: 'highlight: tinted card for a key figure.',
            },
            area: {
                oneOf: ['main', 'aside'],
                description: 'Top-level only. aside: side panel on the right (below the form on phones).',
            },
        },
    },
    group: {
        kind: 'layout',
        description: 'An untitled grid row of components (no card).',
        children: true,
        props: {},
    },
    // ---------------------------------------------------------------- display
    heading: { kind: 'display', description: `A heading showing \`label\`. ${textTemplate}`, props: {} },
    paragraph: {
        kind: 'display',
        description: 'A paragraph of text.',
        props: { text: { type: 'string', description: textTemplate, required: true } },
    },
    alert: {
        kind: 'display',
        description: 'A coloured message box.',
        props: {
            text: { type: 'string', description: textTemplate, required: true },
            severity: {
                oneOf: ['info', 'success', 'warning', 'error'],
                description: 'Colour. Default info.',
            },
        },
    },
    divider: { kind: 'display', description: 'A horizontal line.', props: {} },
    stat: {
        kind: 'display',
        description: 'A key figure: small `label` above a large value, e.g. the premium.',
        props: {
            text: { type: 'string', description: textTemplate, required: true },
            empty: { type: 'string', description: 'Shown while a `{{field}}` in text is empty.' },
        },
    },
    'product-list': {
        kind: 'display',
        description:
            'Cards of the products the tenant offers; choosing one opens that product. Only on tenant-level screens.',
        props: {},
    },
    summary: {
        kind: 'display',
        description: 'Label / value list of data, e.g. on a confirmation screen. true/false show as Yes/No.',
        props: {
            items: {
                type: 'summaryItem[]',
                description: 'Data keys to show, in order: [{ "field": "…", "label": "…" }].',
                required: true,
            },
        },
    },
    // ---------------------------------------------------------------- inputs
    text: { kind: 'input', description: 'Single-line text.', props: textProperties },
    textarea: { kind: 'input', description: 'Multi-line text.', props: textProperties },
    email: { kind: 'input', description: 'Email address, format checked.', props: {} },
    number: {
        kind: 'input',
        description: 'Number.',
        props: {
            min: { type: 'number', description: 'Smallest allowed value.' },
            max: { type: 'number', description: 'Largest allowed value.' },
            prefix: { type: 'string', description: 'Shown before the value, e.g. a currency sign.' },
            suffix: { type: 'string', description: 'Shown after the value, e.g. "years".' },
        },
    },
    date: { kind: 'input', description: 'Date (YYYY-MM-DD).', props: {} },
    select: { kind: 'input', description: 'Drop-down with one choice.', props: choiceProperties },
    radio: {
        kind: 'input',
        description: 'Radio buttons with one choice (best for 2–4 options).',
        props: choiceProperties,
    },
    checkbox: {
        kind: 'input',
        description: 'Yes/no tick box. `required` means it must be ticked.',
        props: {},
    },
    switch: {
        kind: 'input',
        description: 'On/off switch for a setting. `required` means it must be on.',
        props: {},
    },
} as const satisfies Record<string, ComponentDefinition>;

export type ComponentType = keyof typeof componentCatalogue;
export type InputType = {
    [K in ComponentType]: (typeof componentCatalogue)[K]['kind'] extends 'input' ? K : never;
}[ComponentType];

export const isComponentType = (type: string): type is ComponentType =>
    Object.hasOwn(componentCatalogue, type);

/** Every property a component of this type may have. */
export function propertiesOf(type: ComponentType): Readonly<Record<string, PropertyDefinition>> {
    const spec: ComponentDefinition = componentCatalogue[type];
    return { ...commonProperties, ...(spec.kind === 'input' ? inputProperties : {}), ...spec.props };
}
