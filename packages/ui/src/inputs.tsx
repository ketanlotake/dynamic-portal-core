'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useController } from 'react-hook-form';
import {
    Checkbox,
    FormControl,
    FormControlLabel,
    FormHelperText,
    FormLabel,
    InputAdornment,
    MenuItem,
    Radio,
    RadioGroup,
    Switch,
    TextField,
} from '@mui/material';
import { lookupParams, type LookupAnswer, type Option, type TreeNode, type Values } from '@portal/engine';
import { useScreen } from './context.tsx';

/** What every renderer receives. Rules are already evaluated by Node.tsx. */
export type RenderProps = {
    node: TreeNode;
    /** Fixed values + the live values of the fields this component reads. */
    values: Values;
    required: boolean;
    disabled: boolean;
    /** Computed (`value`) fields are read-only. */
    readOnly: boolean;
    error?: string;
    children: ReactNode;
};

export const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** Connects an input to the form: its current value, and `change`, which also runs its effects. */
function useField(node: TreeNode) {
    const { control, changed } = useScreen();
    const { field } = useController({ name: node.id, control });
    const change = (value: unknown) => {
        field.onChange(value);
        changed(node);
    };
    return { field, change };
}

/** Fixed `options`, or the options of a backend lookup, loaded again when its parameters change. */
function useOptions(node: TreeNode, values: Values): { options: Option[]; loading: boolean } {
    const { api, screen, options } = useScreen();
    const params = lookupParams(node, values);
    const key = JSON.stringify(params);
    const [loaded, setLoaded] = useState(options[node.id]);
    const loading = !!node.optionsFrom && loaded?.key !== key;
    useEffect(() => {
        if (!loading) return;
        const controller = new AbortController();
        const query = new URLSearchParams({ screen: screen.id, component: node.id, ...params });
        fetch(`${api}/lookup?${query}`, { signal: controller.signal })
            .then((r) => (r.ok ? r.json() : { options: [] }))
            .then((body: LookupAnswer) => setLoaded({ key, options: body.options }))
            .catch(() => undefined);
        return () => controller.abort();
        // `params` is new on every draw; `key` is its value.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, screen.id, node.id, key, loading]);
    if (!node.optionsFrom) return { options: node.options ?? [], loading };
    return { options: loading ? [] : (loaded?.options ?? []), loading };
}

/** For `keepLabel`: keeps "<id>Label" in step with the value, also for defaults and saved values. */
function useKeptLabel(node: TreeNode, options: Option[], values: Values) {
    const { setValue } = useScreen();
    const label = options.find((o) => o.value === values[node.id])?.label ?? null;
    const kept = values[`${node.id}Label`];
    const stale = !!node.keepLabel && options.length > 0 && kept !== label;
    useEffect(() => {
        if (stale) setValue(`${node.id}Label`, label);
    }, [stale, label, node.id, setValue]);
}

const inputTypes: Record<string, string> = { email: 'email', number: 'number', date: 'date' };

export function InputField({ node, required, disabled, readOnly, error }: RenderProps) {
    const { field, change } = useField(node);
    const isNumber = node.type === 'number';
    return (
        <TextField
            {...field}
            value={field.value ?? ''}
            onChange={({ target }) =>
                change(!isNumber ? target.value : target.value === '' ? null : Number(target.value))
            }
            type={inputTypes[node.type] ?? 'text'}
            multiline={node.type === 'textarea'}
            minRows={node.type === 'textarea' ? 3 : undefined}
            label={node.label}
            placeholder={str(node.placeholder)}
            required={required}
            disabled={disabled}
            error={!!error}
            helperText={error ?? str(node.help)}
            fullWidth
            slotProps={{
                inputLabel: node.type === 'date' || readOnly ? { shrink: true } : undefined,
                input: {
                    readOnly,
                    startAdornment: node.prefix ? (
                        <InputAdornment position="start">{str(node.prefix)}</InputAdornment>
                    ) : undefined,
                    endAdornment: node.suffix ? (
                        <InputAdornment position="end">{str(node.suffix)}</InputAdornment>
                    ) : undefined,
                },
            }}
        />
    );
}

export function SelectField({ node, values, required, disabled, readOnly, error }: RenderProps) {
    const { field, change } = useField(node);
    const { options, loading } = useOptions(node, values);
    useKeptLabel(node, options, values);
    return (
        <TextField
            {...field}
            select
            value={options.some((o) => o.value === field.value) ? field.value : ''}
            onChange={(e) => change(e.target.value)}
            label={node.label}
            required={required}
            disabled={disabled || loading}
            error={!!error}
            helperText={error ?? (loading ? 'Loading…' : str(node.help))}
            fullWidth
            slotProps={{
                input: { readOnly },
                // Keep the label up while options reload, so it never covers the value.
                inputLabel: field.value ? { shrink: true } : undefined,
            }}
        >
            {options.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                    {o.label}
                </MenuItem>
            ))}
        </TextField>
    );
}

export function RadioField({ node, values, required, disabled, error }: RenderProps) {
    const { field, change } = useField(node);
    const { options } = useOptions(node, values);
    useKeptLabel(node, options, values);
    return (
        <FormControl error={!!error} required={required} disabled={disabled}>
            <FormLabel>{node.label}</FormLabel>
            <RadioGroup
                row
                name={field.name}
                value={field.value ?? ''}
                onChange={(e) => change(e.target.value)}
            >
                {options.map((o) => (
                    <FormControlLabel key={o.value} value={o.value} control={<Radio />} label={o.label} />
                ))}
            </RadioGroup>
            <FormHelperText>{error ?? str(node.help)}</FormHelperText>
        </FormControl>
    );
}

/** Checkbox or switch. */
export function ToggleField({ node, required, disabled, error }: RenderProps) {
    const { field, change } = useField(node);
    const Toggle = node.type === 'switch' ? Switch : Checkbox;
    const hint = error ?? str(node.help);
    return (
        <FormControl error={!!error} required={required} disabled={disabled}>
            <FormControlLabel
                label={node.label}
                control={
                    <Toggle
                        name={field.name}
                        checked={field.value === true}
                        onChange={(e) => change(e.target.checked)}
                    />
                }
            />
            {hint && <FormHelperText>{hint}</FormHelperText>}
        </FormControl>
    );
}
