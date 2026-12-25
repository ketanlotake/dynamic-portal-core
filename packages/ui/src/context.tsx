'use client';
import { createContext, useContext } from 'react';
import { useWatch, type Control, type UseFormGetValues, type UseFormSetValue } from 'react-hook-form';
import type { Option, ResolvedScreen, TreeNode, Values } from '@portal/engine';

/** Options of a lookup field, and the lookup parameters (`key`) they were loaded for. */
export type LoadedOptions = { key: string; options: Option[] };

/** What components need from the running screen. Components read live values with useValues. */
type ScreenContextValue = {
    /** `/api/<tenant>/<product>` */
    api: string;
    screen: ResolvedScreen;
    control: Control<Values>;
    setValue: UseFormSetValue<Values>;
    getValues: UseFormGetValues<Values>;
    /** What the screen starts with; a disabled field keeps it. */
    start: Values;
    /** Hidden inputs; they count as empty everywhere. */
    hidden: ReadonlySet<string>;
    setHidden: (hidden: ReadonlySet<string>) => void;
    /** Components whose `call` effect is running. */
    calling: readonly string[];
    /** $tenant, $product, $today…: decided by the server. */
    context: Values;
    /** Context + saved data. */
    fixed: Values;
    /** Lookup options that came with the page, by component id. */
    options: Readonly<Record<string, LoadedOptions>>;
    /** Call after a user changes a component; runs its `on.change` effects. */
    changed: (node: TreeNode) => void;
    /** Fills a field from code, not by the user: like a change, it drops the results the field clears. */
    fill: (id: string, value: unknown) => void;
    /** Removes the messages of a field and of the fields whose checks read it. */
    clearMessages: (id: string) => void;
};

export const ScreenContext = createContext<ScreenContextValue | null>(null);

export function useScreen(): ScreenContextValue {
    const value = useContext(ScreenContext);
    if (!value) throw new Error('useScreen() must be used inside <ScreenRenderer>');
    return value;
}

/** Fixed values + the current values of `fields`, hidden ones empty. Re-draws the caller only when one of them changes. */
export function useValues(fields: readonly string[]): Values {
    const { control, fixed, hidden } = useScreen();
    // A name that is never a field keeps the hook call unconditional when nothing is read.
    const names = fields.length > 0 ? [...fields] : ['$none'];
    const current = useWatch({ control, name: names }) as unknown[];
    const live = names.flatMap((name, i) => {
        if (hidden.has(name)) return [[name, null]];
        return current[i] === undefined ? [] : [[name, current[i]]];
    });
    return { ...fixed, ...Object.fromEntries(live) };
}
