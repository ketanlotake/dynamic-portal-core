'use client';
import type { ReactNode } from 'react';
import { Controller, type Control } from 'react-hook-form';
import {
    Alert,
    Box,
    Card,
    CardContent,
    Checkbox,
    FormControl,
    FormControlLabel,
    FormHelperText,
    FormLabel,
    Grid,
    MenuItem,
    Radio,
    RadioGroup,
    TextField,
    Typography,
} from '@mui/material';
import type { ComponentType } from '@/core/catalogue.ts';
import type { Component } from '@/core/schema.ts';

/** What every renderer receives. `values` = context + saved data + what the user typed. */
export type RenderProps = {
    node: Component;
    control: Control<Record<string, unknown>>;
    values: Readonly<Record<string, unknown>>;
    required: boolean;
    disabled: boolean;
    error?: string;
    children: ReactNode;
};

type Renderer = (props: RenderProps) => ReactNode;

/** `width` in JSON → responsive grid size. Phones always get the full row. */
const widths = { full: 12, half: 6, third: 4, quarter: 3 } as const;
export function gridSize(node: Component) {
    const w = widths[(node.width as keyof typeof widths) ?? 'full'] ?? 12;
    return { xs: 12, sm: w >= 6 ? 12 : 6, md: w };
}

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);
const options = (node: Component) => (node.options as { value: string; label: string }[] | undefined) ?? [];

/** Replaces {{field}} with the current value, so display text can show saved data. */
const fill = (text: string, values: Readonly<Record<string, unknown>>) =>
    text.replace(/\{\{\s*([\w$.-]+)\s*\}\}/g, (_, key: string) => String(values[key] ?? ''));

function inputField(type: string, extra: Record<string, unknown> = {}): Renderer {
    return function InputField({ node, control, required, disabled, error }) {
        return (
            <Controller
                name={node.id}
                control={control}
                render={({ field }) => (
                    <TextField
                        {...field}
                        value={field.value ?? ''}
                        onChange={(e) =>
                            field.onChange(type === 'number' && e.target.value !== '' ? Number(e.target.value) : e.target.value)
                        }
                        type={type}
                        label={node.label}
                        placeholder={str(node.placeholder)}
                        required={required}
                        disabled={disabled}
                        error={!!error}
                        helperText={error ?? str(node.help)}
                        fullWidth
                        slotProps={{ inputLabel: type === 'date' ? { shrink: true } : undefined }}
                        {...extra}
                    />
                )}
            />
        );
    };
}

/**
 * Component type → React renderer, one per catalogue entry (src/core/catalogue.ts); TypeScript
 * fails if one is missing. Screens never import React code.
 */
export const registry: Readonly<Record<ComponentType, Renderer>> = {
    section: ({ node, children }) => (
        <Card variant="outlined">
            <CardContent>
                {node.label && (
                    <Typography variant="h6" component="h2" gutterBottom>
                        {node.label}
                    </Typography>
                )}
                <Grid container spacing={2}>
                    {children}
                </Grid>
            </CardContent>
        </Card>
    ),
    group: ({ children }) => (
        <Grid container spacing={2}>
            {children}
        </Grid>
    ),
    heading: ({ node, values }) => (
        <Typography variant="h5" component="h2">
            {fill(node.label ?? '', values)}
        </Typography>
    ),
    paragraph: ({ node, values }) => <Typography>{fill(str(node.text) ?? '', values)}</Typography>,
    alert: ({ node, values }) => (
        <Alert severity={(str(node.severity) as 'info' | 'success' | 'warning' | 'error') ?? 'info'}>
            {fill(str(node.text) ?? '', values)}
        </Alert>
    ),
    summary: ({ node, values }) => {
        const items = (node.items as { field: string; label: string }[] | undefined) ?? [];
        return (
            <Box component="dl" sx={{ m: 0, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' }, gap: 1 }}>
                {items.map(({ field, label }) => (
                    <Box key={field} sx={{ display: 'contents' }}>
                        <Typography component="dt" color="text.secondary">
                            {label}
                        </Typography>
                        <Typography component="dd" sx={{ m: 0 }}>
                            {format(values[field])}
                        </Typography>
                    </Box>
                ))}
            </Box>
        );
    },

    text: inputField('text'),
    email: inputField('email'),
    number: inputField('number'),
    date: inputField('date'),
    textarea: inputField('text', { multiline: true, minRows: 3 }),
    select: function SelectField(props) {
        const { node } = props;
        return inputField('text', {
            select: true,
            children: options(node).map((o) => (
                <MenuItem key={o.value} value={o.value}>
                    {o.label}
                </MenuItem>
            )),
        })(props);
    },
    radio: ({ node, control, required, disabled, error }) => (
        <Controller
            name={node.id}
            control={control}
            render={({ field }) => (
                <FormControl error={!!error} required={required} disabled={disabled}>
                    <FormLabel>{node.label}</FormLabel>
                    <RadioGroup row {...field} value={field.value ?? ''}>
                        {options(node).map((o) => (
                            <FormControlLabel key={o.value} value={o.value} control={<Radio />} label={o.label} />
                        ))}
                    </RadioGroup>
                    {error && <FormHelperText>{error}</FormHelperText>}
                </FormControl>
            )}
        />
    ),
    checkbox: ({ node, control, required, disabled, error }) => (
        <Controller
            name={node.id}
            control={control}
            render={({ field }) => (
                <FormControl error={!!error} required={required} disabled={disabled}>
                    <FormControlLabel
                        control={<Checkbox checked={field.value === true} onChange={(e) => field.onChange(e.target.checked)} />}
                        label={node.label}
                    />
                    {error && <FormHelperText>{error}</FormHelperText>}
                </FormControl>
            )}
        />
    ),
};

function format(value: unknown): string {
    if (value === undefined || value === null || value === '') return '—';
    if (value === true) return 'Yes';
    if (value === false) return 'No';
    return String(value);
}
