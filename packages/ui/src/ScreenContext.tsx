'use client';
import { createContext, use, useContext } from 'react';
import { useWatch, type Control, type UseFormGetValues, type UseFormSetValue } from 'react-hook-form';
import type { BrowserScreen, Option, ComponentNode, Values } from '@portal/engine';

/** Options of a lookup field, and the lookup parameters (`key`) they were loaded for. */
export type LoadedOptions = { key: string; options: Option[] };

/**
 * What components need from the running screen. It stays the same object until the saved work changes,
 * so nothing here re-draws a component while the user works. Components read live values with useFieldValues.
 */
type ScreenContextValue = {
    /** `/api/<tenant>/<product>` */
    apiPath: string;
    screen: BrowserScreen;
    control: Control<Values>;
    setValue: UseFormSetValue<Values>;
    getValues: UseFormGetValues<Values>;
    /** What the screen starts with; a disabled field keeps it. */
    initialValues: Values;
    setHidden: (hidden: ReadonlySet<string>) => void;
    /** $tenant, $product, $today…: decided by the server. */
    context: Values;
    /** Context + saved data. */
    fixedValues: Values;
    /** Lookup options that came with the page, by component id. */
    options: Readonly<Record<string, LoadedOptions>>;
    /** Call after a user changes a component; runs its `on.change` effects. */
    handleChange: (node: ComponentNode) => void;
    /** Fills a field from code, not by the user: like a change, it drops the results the field clears. */
    fillField: (id: string, value: unknown) => void;
    /** Removes the messages of a field and of the fields whose checks read it. */
    clearMessages: (id: string) => void;
};

export const ScreenContext = createContext<ScreenContextValue | null>(null);

/** Hidden inputs; they count as empty everywhere. Re-draws only the components that read other fields. */
export const HiddenInputsContext = createContext<ReadonlySet<string>>(new Set());
/** Components whose `call` effect is running. Re-draws only the components that have one. */
export const RunningCallsContext = createContext<readonly string[]>([]);

export function useScreenContext(): ScreenContextValue {
    const value = useContext(ScreenContext);
    if (!value) throw new Error('useScreenContext() must be used inside <ScreenRenderer>');
    return value;
}

/** Fixed values + the current values of `fields`, hidden ones empty. Re-draws the caller only when one of them changes. */
export function useFieldValues(fields: readonly string[]): Values {
    const { control, fixedValues } = useScreenContext();
    // Nothing read: `disabled`, so the form never re-draws the caller.
    const current = useWatch({ control, name: [...fields], disabled: fields.length === 0 }) as unknown[];
    if (fields.length === 0) return fixedValues;
    const hidden = use(HiddenInputsContext);
    const liveValues = fields.flatMap((name, i) => {
        if (hidden.has(name)) return [[name, null]];
        return current[i] === undefined ? [] : [[name, current[i]]];
    });
    return { ...fixedValues, ...Object.fromEntries(liveValues) };
}
