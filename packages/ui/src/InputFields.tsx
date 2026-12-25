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
    Link,
    MenuItem,
    Radio,
    RadioGroup,
    Switch,
    TextField,
} from '@mui/material';
import {
    inputsFilledByEffects,
    isKnownOption,
    isFilled,
    lookupParams,
    type LookupResponse,
    type Option,
    type ComponentNode,
    type Values,
} from '@portal/engine';
import { useScreenContext } from './ScreenContext.tsx';
import { sendPortalRequest, requestTimeoutMs } from './portalClient.ts';

/** What every renderer receives. Rules are already evaluated by ScreenComponents.tsx. */
export type ComponentRendererProps = {
    node: ComponentNode;
    /** Fixed values + the live values of the fields this component reads. */
    values: Values;
    required: boolean;
    disabled: boolean;
    /** Computed (`value`) fields are read-only. */
    readOnly: boolean;
    error?: string;
    /** Hint under the field; "Loading…" while its `call` effect runs. */
    help?: string;
    children: ReactNode;
};

export const textOrUndefined = (v: unknown) => (typeof v === 'string' ? v : undefined);

const findOptionLabel = (options: Option[], value: unknown) =>
    options.find((o) => o.value === value)?.label ?? null;

/** Connects an input to the form: its current value, and `change`, which also runs its effects. */
function useFormField(node: ComponentNode) {
    const { control, handleChange: runChangeEffects, setValue } = useScreenContext();
    const { field } = useController({ name: node.id, control });
    const handleChange = (value: unknown, options?: Option[]) => {
        field.onChange(value);
        // Before the effects, which may read the label of the new choice.
        if (node.keepLabel && options) setValue(`${node.id}Label`, findOptionLabel(options, value));
        runChangeEffects(node);
    };
    return { field, change: handleChange };
}

type FieldOptions = { options: Option[]; loading: boolean; help?: ReactNode };

/**
 * Choices of a select or radio: fixed `options`, or those of a backend lookup, loaded again when its
 * parameters change. A value that is no longer a choice is removed, unless the field is disabled;
 * choices that cannot be loaded show a message and "Try again".
 */
function useFieldOptions(
    { node, values, readOnly, disabled, help }: ComponentRendererProps,
    value: unknown,
): FieldOptions {
    const { apiPath, screen, options, fillField } = useScreenContext();
    const params = lookupParams(node, values);
    const key = JSON.stringify(params);
    const [loaded, setLoaded] = useState<{ key: string; options?: Option[] } | undefined>(options[node.id]);
    const loading = !!node.optionsFrom && loaded?.key !== key;
    useEffect(() => {
        if (!loading) return;
        let current = true;
        const controller = new AbortController();
        const query = new URLSearchParams({ screen: screen.id, component: node.id, ...params });
        const finish = (options?: Option[]) => {
            if (current) setLoaded({ key, options });
        };
        sendPortalRequest<LookupResponse>(`${apiPath}/lookup?${query}`, controller, requestTimeoutMs).then(
            (answer) => finish(answer.ok ? answer.body.options : undefined),
            () => finish(),
        );
        return () => {
            current = false;
            controller.abort();
        };
        // `params` is new on every draw; `key` is its value.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [apiPath, screen.id, node.id, key, loading]);

    const knownOptions = node.optionsFrom ? (loading ? undefined : loaded?.options) : (node.options ?? []);
    // `applyInputStates` keeps the value of a disabled field that no effect fills, so removing it here would never end.
    const keepsValue = readOnly || (disabled && !inputsFilledByEffects(screen).has(node.id));
    const isNoLongerAnOption =
        !!knownOptions && !keepsValue && isFilled(value) && !isKnownOption(knownOptions, value);
    useEffect(() => {
        if (isNoLongerAnOption) fillField(node.id, null);
    });
    useSavedOptionLabel(node, knownOptions ?? [], values);

    const failed = !loading && !knownOptions;
    const retry = (
        <>
            The choices could not be loaded.{' '}
            <Link component="button" type="button" variant="caption" onClick={() => setLoaded(undefined)}>
                Try again
            </Link>
        </>
    );
    return { options: knownOptions ?? [], loading, help: loading ? 'Loading…' : failed ? retry : help };
}

/** For `keepLabel`: keeps "<id>Label" in step with the value, also for defaults and saved values. */
function useSavedOptionLabel(node: ComponentNode, options: Option[], values: Values) {
    const { setValue } = useScreenContext();
    const label = findOptionLabel(options, values[node.id]);
    const savedLabel = values[`${node.id}Label`];
    const isOutdated = !!node.keepLabel && options.length > 0 && savedLabel !== label;
    useEffect(() => {
        if (isOutdated) setValue(`${node.id}Label`, label);
    }, [isOutdated, label, node.id, setValue]);
}

const htmlInputTypes: Record<string, string> = { email: 'email', number: 'number', date: 'date' };

export function InputField({ node, required, disabled, readOnly, error, help }: ComponentRendererProps) {
    const { field, change: handleChange } = useFormField(node);
    const isNumber = node.type === 'number';
    return (
        <TextField
            {...field}
            value={field.value ?? ''}
            onChange={({ target }) =>
                handleChange(!isNumber ? target.value : target.value === '' ? null : Number(target.value))
            }
            type={htmlInputTypes[node.type] ?? 'text'}
            multiline={node.type === 'textarea'}
            minRows={node.type === 'textarea' ? 3 : undefined}
            label={node.label}
            placeholder={textOrUndefined(node.placeholder)}
            required={required}
            disabled={disabled}
            error={!!error}
            helperText={error ?? help}
            fullWidth
            slotProps={{
                inputLabel: node.type === 'date' || readOnly ? { shrink: true } : undefined,
                input: {
                    readOnly,
                    startAdornment: node.prefix ? (
                        <InputAdornment position="start">{textOrUndefined(node.prefix)}</InputAdornment>
                    ) : undefined,
                    endAdornment: node.suffix ? (
                        <InputAdornment position="end">{textOrUndefined(node.suffix)}</InputAdornment>
                    ) : undefined,
                },
            }}
        />
    );
}

export function SelectField(props: ComponentRendererProps) {
    const { node, required, disabled, readOnly, error } = props;
    const { field, change: handleChange } = useFormField(node);
    const { options, loading, help } = useFieldOptions(props, field.value);
    return (
        <TextField
            {...field}
            select
            value={isKnownOption(options, field.value) ? field.value : ''}
            onChange={(e) => handleChange(e.target.value, options)}
            label={node.label}
            required={required}
            disabled={disabled || loading}
            error={!!error}
            helperText={error ?? help}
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

export function RadioField(props: ComponentRendererProps) {
    const { node, required, disabled, readOnly, error } = props;
    const { field, change: handleChange } = useFormField(node);
    const { options, help } = useFieldOptions(props, field.value);
    return (
        <FormControl error={!!error} required={required} disabled={disabled || readOnly}>
            <FormLabel>{node.label}</FormLabel>
            <RadioGroup
                row
                name={field.name}
                value={field.value ?? ''}
                onChange={(e) => handleChange(e.target.value, options)}
            >
                {options.map((o) => (
                    <FormControlLabel key={o.value} value={o.value} control={<Radio />} label={o.label} />
                ))}
            </RadioGroup>
            <FormHelperText>{error ?? help}</FormHelperText>
        </FormControl>
    );
}

/** Checkbox or switch. */
export function ToggleField({ node, required, disabled, readOnly, error, help }: ComponentRendererProps) {
    const { field, change: handleChange } = useFormField(node);
    const Toggle = node.type === 'switch' ? Switch : Checkbox;
    const hint = error ?? help;
    return (
        <FormControl error={!!error} required={required} disabled={disabled || readOnly}>
            <FormControlLabel
                label={node.label}
                control={
                    <Toggle
                        name={field.name}
                        checked={field.value === true}
                        onChange={(e) => handleChange(e.target.checked)}
                    />
                }
            />
            {hint && <FormHelperText>{hint}</FormHelperText>}
        </FormControl>
    );
}
