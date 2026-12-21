'use client';
import { createContext, useContext } from 'react';
import type { Control, UseFormSetValue } from 'react-hook-form';
import type { Component } from '@portal/engine';

export type Values = Record<string, unknown>;

/** What renderers need from the running screen. Provided by ScreenRenderer. */
export type ScreenContextValue = {
    /** `/api/<tenant>/<product>` */
    api: string;
    screenId: string;
    control: Control<Values>;
    setValue: UseFormSetValue<Values>;
    /** Context + saved data + current form values. */
    values: Values;
    /** Call after a user changes a component; runs its `on.change` effects. */
    changed: (node: Component) => void;
};

export const ScreenContext = createContext<ScreenContextValue | null>(null);

export function useScreen(): ScreenContextValue {
    const value = useContext(ScreenContext);
    if (!value) throw new Error('useScreen() must be used inside <ScreenRenderer>');
    return value;
}
