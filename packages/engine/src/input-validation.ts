import { componentCatalogue, isComponentType, type InputType } from './component-catalogue.ts';
import { evaluateRule, isDate, isFilled, toNumber, type RuleInput } from './rule-evaluator.ts';
import type { ComponentConfig, Option, Screen } from './schema/screen-schema.ts';
import { listComponents, type ComponentTree, type ComponentNode } from './component-tree.ts';

/** Returns the error message, or undefined when the value is fine. */
type ValueCheck = (value: unknown, c: ComponentConfig) => string | undefined;

const checkText: ValueCheck = (value, c) => {
    const s = String(value);
    if (typeof c.maxLength === 'number' && s.length > c.maxLength) return `At most ${c.maxLength} characters`;
    if (typeof c.pattern === 'string' && !new RegExp(c.pattern).test(s))
        return typeof c.patternMessage === 'string' ? c.patternMessage : 'Invalid format';
    return undefined;
};

/** Whether a value is one of the options. */
export const isKnownOption = (options: readonly Option[], value: unknown) =>
    options.some((o) => o.value === value);

const checkOption: ValueCheck = (v, c) =>
    c.options && !isKnownOption(c.options, v) ? 'Choose one of the options' : undefined;

/** How each input type's value is checked. TypeScript requires one entry per catalogue input. */
const valueChecks: Readonly<Record<InputType, ValueCheck>> = {
    text: checkText,
    textarea: checkText,
    email: (v) => (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(v)) ? undefined : 'Enter a valid email'),
    number: (v, c) => {
        const n = toNumber(v);
        if (Number.isNaN(n)) return 'Enter a number';
        if (typeof c.min === 'number' && n < c.min) return `Minimum is ${c.min}`;
        if (typeof c.max === 'number' && n > c.max) return `Maximum is ${c.max}`;
        return undefined;
    },
    date: (v) => (isDate(v) ? undefined : 'Enter a valid date'),
    select: checkOption,
    radio: checkOption,
    checkbox: () => undefined,
    switch: () => undefined,
};

/** Why an input does not take this value, e.g. not one of its options; undefined = it does. */
export const checkValue = (value: unknown, c: ComponentConfig) => valueChecks[c.type as InputType](value, c);

export const isInput = (c: ComponentConfig) =>
    isComponentType(c.type) && componentCatalogue[c.type].kind === 'input';
export const isToggle = (c: ComponentConfig) => c.type === 'checkbox' || c.type === 'switch';

/** Visible inputs for the given values, in screen order. A hidden parent hides its children. */
export function visibleInputs(tree: ComponentTree, input: RuleInput, ids = tree.rootIds): ComponentNode[] {
    return ids.flatMap((id) => {
        const node = tree.nodes.get(id);
        if (!node || !evaluateRule(node.visible, input, true)) return [];
        return [...(isInput(node) ? [node] : []), ...visibleInputs(tree, input, node.childIds)];
    });
}

/** Inputs that an effect may fill even while they are disabled: `set` targets and the `fills` of a `call`. */
export const inputsFilledByEffects = (tree: ComponentTree): ReadonlySet<string> =>
    new Set(
        listComponents(tree).flatMap((c) =>
            (c.on?.change ?? []).flatMap((e) => ('set' in e ? [e.set] : 'call' in e ? (e.fills ?? []) : [])),
        ),
    );

type ValidationResult = { fields: Record<string, string>; form: string[] };

/**
 * Field checks (required, type, field validations) and screen validations for one action.
 * Runs the same in the browser (instant feedback) and on the server (the real gate). `options` are the
 * choices of lookup fields by id; the server passes them, so a value that is not a choice is refused.
 * A disabled field is skipped; when an effect may fill it, only its type and limits are checked.
 */
export function validateScreen(
    screen: ComponentTree & Pick<Screen, 'validations'>,
    values: RuleInput,
    context: RuleInput,
    actionId: string,
    options: Readonly<Record<string, Option[]>> = {},
): ValidationResult {
    const input = { ...values, ...context };
    const fields: Record<string, string> = {};
    const filled = inputsFilledByEffects(screen);
    for (const field of visibleInputs(screen, input)) {
        const disabled = evaluateRule(field.disabled, input);
        if (disabled && !filled.has(field.id)) continue;
        const value = values[field.id];
        const empty = isToggle(field) ? value !== true : !isFilled(value);
        if (empty) {
            if (!disabled && evaluateRule(field.required, input)) fields[field.id] = 'Required';
            continue;
        }
        const message =
            valueChecks[field.type as InputType](value, { options: options[field.id], ...field }) ??
            (disabled ? undefined : field.validations?.find((v) => !evaluateRule(v.rule, input))?.message);
        if (message) fields[field.id] = message;
    }
    const form: string[] = [];
    for (const v of screen.validations) {
        if (v.actions && !v.actions.includes(actionId)) continue;
        if (evaluateRule(v.rule, input)) continue;
        if (v.field && !fields[v.field]) fields[v.field] = v.message;
        else if (!v.field) form.push(v.message);
    }
    return { fields, form };
}

export const isValid = (r: ValidationResult) => Object.keys(r.fields).length === 0 && r.form.length === 0;
