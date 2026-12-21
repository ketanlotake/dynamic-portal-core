'use client';
import { createContext, useContext, useMemo } from 'react';
import { useWatch, type Control, type UseFormGetValues, type UseFormSetValue } from 'react-hook-form';
import type { Component } from '@portal/engine';

export type Values = Record<string, unknown>;

/**
 * What renderers need from the running screen. Provided by ScreenRenderer. Everything here is
 * stable for the life of the screen, so the context never re-draws the form; components read
 * changing values with useValues, for the fields they use only.
 */
export type ScreenContextValue = {
    /** `/api/<tenant>/<product>` */
    api: string;
    screenId: string;
    control: Control<Values>;
    setValue: UseFormSetValue<Values>;
    getValues: UseFormGetValues<Values>;
    /** Context ($tenant, $product…) + saved data. Never changes while the screen is open. */
    fixed: Values;
    /** Call after a user changes a component; runs its `on.change` effects. */
    changed: (node: Component) => void;
};

export const ScreenContext = createContext<ScreenContextValue | null>(null);

export function useScreen(): ScreenContextValue {
    const value = useContext(ScreenContext);
    if (!value) throw new Error('useScreen() must be used inside <ScreenRenderer>');
    return value;
}

/** Fixed values + the current values of `fields`. Re-draws the caller only when one of them changes. */
export function useValues(fields: readonly string[]): Values {
    const { control, fixed } = useScreen();
    // A name that is never a field keeps the hook call unconditional when nothing is read.
    const names = fields.length > 0 ? [...fields] : ['$none'];
    const current = useWatch({ control, name: names }) as unknown[];
    const key = JSON.stringify(current);
    return useMemo(() => {
        const values: Values = { ...fixed };
        names.forEach((n, i) => {
            if (current[i] !== undefined) values[n] = current[i];
        });
        return values;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fixed, key]);
}
