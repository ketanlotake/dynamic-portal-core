import type { TreeNode } from './tree.ts';

/**
 * The component catalogue: every component type a screen may use, what it is for and its
 * properties. It is plain data so people and AI agents can read it (docs/catalogue.md is
 * generated from it) and `pnpm check:config` rejects anything not listed here.
 *
 * To add a type: one entry here, one renderer in packages/ui/src/registry.tsx and, for an input,
 * one validator in fields.ts. TypeScript fails until all of them exist.
 */
export type PropSpec = Readonly<{ type: string; description: string; required?: boolean }>;

export type ComponentSpec = Readonly<{
    kind: 'input' | 'layout' | 'display';
    description: string;
    children?: boolean;
    props: Readonly<Record<string, PropSpec>>;
}>;

/** Properties every component accepts. */
export const commonProps = {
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
        type: '"full" | "half" | "third" | "quarter"',
        description: 'Share of the row on wide screens. Phones always use the full row.',
    },
    description: { type: 'string', description: 'Why it exists, for people and AI. Not shown to users.' },
} as const satisfies Record<string, PropSpec>;

/** Extra properties every input accepts. */
export const inputProps = {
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
} as const satisfies Record<string, PropSpec>;

const textProps = {
    maxLength: { type: 'number', description: 'Maximum number of characters.' },
    pattern: { type: 'string', description: 'Regular expression the value must match.' },
    patternMessage: { type: 'string', description: 'Error shown when `pattern` does not match.' },
} as const;

const optionProps = {
    options: {
        type: '{ value: string, label: string }[]',
        description: 'Fixed choices. Use this or optionsFrom.',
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

export const catalogue = {
    // ---------------------------------------------------------------- layout
    section: {
        kind: 'layout',
        description: 'A titled card that groups components in a responsive grid.',
        children: true,
        props: {
            icon: {
                type: '"person" | "mail" | "shield" | "check"',
                description: 'Icon before the title.',
            },
            collapsible: { type: 'boolean', description: 'The title opens and closes the card.' },
            variant: {
                type: '"plain" | "highlight"',
                description: 'highlight: tinted card for a key figure.',
            },
            area: {
                type: '"main" | "aside"',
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
                type: '"info" | "success" | "warning" | "error"',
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
                type: '{ field: string, label: string }[]',
                description: 'Data keys to show, in order.',
                required: true,
            },
        },
    },
    // ---------------------------------------------------------------- inputs
    text: { kind: 'input', description: 'Single-line text.', props: textProps },
    textarea: { kind: 'input', description: 'Multi-line text.', props: textProps },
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
    select: { kind: 'input', description: 'Drop-down with one choice.', props: optionProps },
    radio: {
        kind: 'input',
        description: 'Radio buttons with one choice (best for 2–4 options).',
        props: optionProps,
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
} as const satisfies Record<string, ComponentSpec>;

export type ComponentType = keyof typeof catalogue;
export type InputType = {
    [K in ComponentType]: (typeof catalogue)[K]['kind'] extends 'input' ? K : never;
}[ComponentType];

export const isComponentType = (type: string): type is ComponentType => Object.hasOwn(catalogue, type);

/** Problems with one component against the catalogue (unknown type, unknown or missing props, children). */
export function checkComponent({ parentId: _, childIds, ...node }: TreeNode): string[] {
    const type = String(node.type);
    if (!isComponentType(type)) return [`unknown component type "${type}" (see docs/catalogue.md)`];
    const spec: ComponentSpec = catalogue[type];
    const allowed: Record<string, PropSpec> = {
        ...commonProps,
        ...(spec.kind === 'input' ? inputProps : {}),
        ...spec.props,
    };
    const problems: string[] = [];
    if (childIds.length && !spec.children) problems.push(`"${node.id}": ${type} cannot have children`);
    for (const key of Object.keys(node))
        if (!(key in allowed)) problems.push(`"${node.id}": unknown property "${key}" for ${type}`);
    for (const [key, prop] of Object.entries(spec.props))
        if (prop.required && node[key] === undefined) problems.push(`"${node.id}": ${type} needs "${key}"`);
    for (const [key, { type: wanted }] of Object.entries(allowed)) {
        const value = node[key];
        const fits = wanted.startsWith('"')
            ? wanted.split(' | ').includes(JSON.stringify(value))
            : !['string', 'number', 'boolean'].includes(wanted) || typeof value === wanted;
        if (value !== undefined && !fits)
            problems.push(`"${node.id}": "${key}" must be ${wanted}, not ${JSON.stringify(value)}`);
    }
    if ('optionsFrom' in spec.props && !node.options === !node.optionsFrom)
        problems.push(`"${node.id}": ${type} needs exactly one of "options" or "optionsFrom"`);
    return problems;
}
