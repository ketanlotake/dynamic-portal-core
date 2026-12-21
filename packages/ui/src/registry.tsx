'use client';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Controller, useFormState } from 'react-hook-form';
import {
    Alert,
    Box,
    Button,
    Card,
    CardActions,
    CardContent,
    Checkbox,
    Divider,
    FormControl,
    FormControlLabel,
    FormHelperText,
    FormLabel,
    Grid,
    InputAdornment,
    MenuItem,
    Radio,
    RadioGroup,
    Switch,
    TextField,
    Paper,
    Stack,
    Typography,
    alpha,
} from '@mui/material';
import { compute, isInput, walk, type Component, type ComponentType, type Option } from '@portal/engine';
import { useScreen, type Values } from './context.tsx';
import { SectionIcon, surface, type IconName } from './frame.tsx';

/** What every renderer receives. Rules are already evaluated by ScreenRenderer. */
export type RenderProps = {
    node: Component;
    /** Fixed values + the live values of the fields this component reads. */
    values: Values;
    required: boolean;
    disabled: boolean;
    /** Computed (`value`) fields are read-only. */
    readOnly: boolean;
    error?: string;
    children: ReactNode;
};

type Renderer = (props: RenderProps) => ReactNode;

/** `width` → responsive grid size; phones always get the full row. */
const widths = { full: 12, half: 6, third: 4, quarter: 3 } as const;
export function gridSize(node: Component) {
    const w = widths[(node.width as keyof typeof widths) ?? 'full'] ?? 12;
    return { xs: 12, sm: w >= 6 ? 12 : 6, md: w };
}

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** `{{field}}` → current value (form data, saved data or $tenant / $product). */
export const fill = (text: string, values: Values) =>
    text.replace(/\{\{\s*([\w$.-]+)\s*\}\}/g, (_, key: string) => display(values[key]));

export function display(value: unknown): string {
    if (value === undefined || value === null || value === '') return '—';
    if (value === true) return 'Yes';
    if (value === false) return 'No';
    if (typeof value === 'number') return value.toLocaleString();
    return String(value);
}

/** Fixed `options`, or options from a backend lookup that reloads when its parameters change. */
function useOptions(node: Component, values: Values): { options: Option[]; loading: boolean } {
    const { api, screenId } = useScreen();
    const params = node.optionsFrom
        ? Object.fromEntries(
              Object.entries(node.optionsFrom.params ?? {}).map(([k, e]) => [
                  k,
                  String(compute(e, values) ?? ''),
              ]),
          )
        : {};
    const key = JSON.stringify(params);
    const [loaded, setLoaded] = useState<{ key: string; options: Option[] }>();
    useEffect(() => {
        if (!node.optionsFrom) return;
        const controller = new AbortController();
        const query = new URLSearchParams({ screen: screenId, component: node.id, ...params });
        fetch(`${api}/lookup?${query}`, { signal: controller.signal })
            .then((r) => (r.ok ? r.json() : { options: [] }))
            .then((body: { options: Option[] }) => setLoaded({ key, options: body.options }))
            .catch(() => undefined);
        return () => controller.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [api, screenId, node.id, key]);
    if (!node.optionsFrom) return { options: node.options ?? [], loading: false };
    return { options: loaded?.key === key ? loaded.options : [], loading: loaded?.key !== key };
}

/** For `keepLabel`: keeps "<id>Label" in step with the value, also for defaults and saved values. */
function useKeptLabel(node: Component, options: Option[], values: Values) {
    const { setValue } = useScreen();
    const label = node.keepLabel
        ? (options.find((o) => o.value === values[node.id])?.label ?? null)
        : undefined;
    useEffect(() => {
        if (label !== undefined && options.length > 0 && values[`${node.id}Label`] !== label)
            setValue(`${node.id}Label`, label);
    }, [label, options.length, node.id, values, setValue]);
}

function InputField({
    node,
    required,
    disabled,
    readOnly,
    error,
    type,
    extra,
}: RenderProps & { type: string; extra?: object }) {
    const { control, changed } = useScreen();
    return (
        <Controller
            name={node.id}
            control={control}
            render={({ field }) => (
                <TextField
                    {...field}
                    value={field.value ?? ''}
                    onChange={(e) => {
                        const raw = e.target.value;
                        field.onChange(type === 'number' ? (raw === '' ? null : Number(raw)) : raw);
                        changed(node);
                    }}
                    type={type}
                    label={node.label}
                    placeholder={str(node.placeholder)}
                    required={required}
                    disabled={disabled}
                    error={!!error}
                    helperText={error ?? str(node.help)}
                    fullWidth
                    slotProps={{
                        inputLabel: type === 'date' || readOnly ? { shrink: true } : undefined,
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
                    {...extra}
                />
            )}
        />
    );
}

function SelectField(props: RenderProps) {
    const { node, values, required, disabled, readOnly, error } = props;
    const { control, changed } = useScreen();
    const { options, loading } = useOptions(node, values);
    useKeptLabel(node, options, values);
    return (
        <Controller
            name={node.id}
            control={control}
            render={({ field }) => (
                <TextField
                    {...field}
                    select
                    value={options.some((o) => o.value === field.value) ? field.value : ''}
                    onChange={(e) => {
                        field.onChange(e.target.value);
                        changed(node);
                    }}
                    label={node.label}
                    required={required}
                    disabled={disabled || loading}
                    error={!!error}
                    helperText={error ?? (loading ? 'Loading…' : str(node.help))}
                    fullWidth
                    slotProps={{
                        input: { readOnly },
                        // Keep the label up while options reload, so it never overlaps the value.
                        inputLabel: field.value != null && field.value !== '' ? { shrink: true } : undefined,
                    }}
                >
                    {options.map((o) => (
                        <MenuItem key={o.value} value={o.value}>
                            {o.label}
                        </MenuItem>
                    ))}
                </TextField>
            )}
        />
    );
}

function RadioField({ node, values, required, disabled, error }: RenderProps) {
    const { control, changed } = useScreen();
    const { options } = useOptions(node, values);
    useKeptLabel(node, options, values);
    return (
        <Controller
            name={node.id}
            control={control}
            render={({ field }) => (
                <FormControl error={!!error} required={required} disabled={disabled}>
                    <FormLabel>{node.label}</FormLabel>
                    <RadioGroup
                        row
                        name={field.name}
                        value={field.value ?? ''}
                        onChange={(e) => {
                            field.onChange(e.target.value);
                            changed(node);
                        }}
                    >
                        {options.map((o) => (
                            <FormControlLabel
                                key={o.value}
                                value={o.value}
                                control={<Radio />}
                                label={o.label}
                            />
                        ))}
                    </RadioGroup>
                    <FormHelperText>{error ?? str(node.help)}</FormHelperText>
                </FormControl>
            )}
        />
    );
}

function ToggleField({
    node,
    required,
    disabled,
    error,
    kind,
}: RenderProps & { kind: 'checkbox' | 'switch' }) {
    const { control, changed } = useScreen();
    const Toggle = kind === 'switch' ? Switch : Checkbox;
    return (
        <Controller
            name={node.id}
            control={control}
            render={({ field }) => (
                <FormControl error={!!error} required={required} disabled={disabled}>
                    <FormControlLabel
                        label={node.label}
                        control={
                            <Toggle
                                name={field.name}
                                checked={field.value === true}
                                onChange={(e) => {
                                    field.onChange(e.target.checked);
                                    changed(node);
                                }}
                            />
                        }
                    />
                    {(error ?? str(node.help)) && <FormHelperText>{error ?? str(node.help)}</FormHelperText>}
                </FormControl>
            )}
        />
    );
}

function Summary({ node, values }: RenderProps) {
    const items = (node.items as { field: string; label: string }[] | undefined) ?? [];
    return (
        <Box component="dl" sx={{ m: 0 }}>
            {items.map(({ field, label }) => (
                <Box
                    key={field}
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'minmax(0,1fr) minmax(0,2fr)' },
                        columnGap: 2,
                        py: 1,
                        borderBottom: 1,
                        borderColor: 'divider',
                        '&:last-of-type': { borderBottom: 0 },
                    }}
                >
                    <Typography component="dt" variant="body2" color="text.secondary">
                        {label}
                    </Typography>
                    <Typography
                        component="dd"
                        variant="body2"
                        sx={{ m: 0, fontWeight: 500, overflowWrap: 'anywhere' }}
                    >
                        {display(values[field])}
                    </Typography>
                </Box>
            ))}
        </Box>
    );
}

/** A key figure: small label, large value. Shows `empty` while a field in the text has no value. */
function Stat({ node, values }: RenderProps) {
    const text = str(node.text) ?? '';
    const missing = [...text.matchAll(/\{\{\s*([\w$.-]+)\s*\}\}/g)].some((m) => {
        const v = values[m[1]!];
        return v === undefined || v === null || v === '';
    });
    return (
        <Box sx={{ borderRadius: 1, p: 2, bgcolor: 'background.paper' }}>
            <Typography color="text.secondary" variant="body2">
                {node.label}
            </Typography>
            <Typography
                component="p"
                role="status"
                sx={{
                    fontSize: { xs: 27, sm: 32 },
                    fontWeight: 750,
                    letterSpacing: '-.04em',
                    lineHeight: 1.15,
                    overflowWrap: 'anywhere',
                    fontVariantNumeric: 'tabular-nums',
                }}
            >
                {missing ? (str(node.empty) ?? '—') : fill(text, values)}
            </Typography>
        </Box>
    );
}

/**
 * Section card: optional icon, title and subtitle; `collapsible` opens and closes it (inputs stay
 * mounted so values and validation keep working) and it opens by itself when an input inside has
 * an error. `highlight` = tinted card with a large title.
 */
function Section({ node, children }: RenderProps) {
    const id = useId();
    const { control } = useScreen();
    const inputs = useMemo(
        () =>
            walk(node.children ?? [])
                .filter(isInput)
                .map((c) => c.id),
        [node],
    );
    const { errors } = useFormState({ control, name: inputs.length ? inputs : ['$none'] });
    const hasError = inputs.some((i) => errors[i]);
    const [open, setOpen] = useState(node.collapsed !== true);
    const shown = !node.collapsible || open || hasError;
    const highlight = node.variant === 'highlight';
    const icon = str(node.icon) as IconName | undefined;
    const title = (
        <Box sx={{ flex: 1, minWidth: 0 }}>
            <Typography
                component="span"
                id={`${id}-title`}
                sx={
                    highlight
                        ? {
                              display: 'block',
                              fontSize: { xs: 20, sm: 23 },
                              fontWeight: 750,
                              letterSpacing: '-.035em',
                          }
                        : { display: 'block', fontWeight: 650, fontSize: { xs: 15, sm: 17 } }
                }
            >
                {node.label}
            </Typography>
            {str(node.subtitle) && (
                <Typography component="span" display="block" color="text.secondary" variant="body2">
                    {str(node.subtitle)}
                </Typography>
            )}
        </Box>
    );
    const header = node.collapsible ? (
        <Button
            type="button"
            aria-expanded={shown}
            aria-controls={`${id}-content`}
            onClick={() => setOpen(!shown)}
            sx={{
                flex: 1,
                minWidth: 0,
                justifyContent: 'flex-start',
                textAlign: 'left',
                color: 'text.primary',
                gap: 1.5,
                p: 0,
            }}
        >
            {icon && <SectionIcon name={icon} />}
            {title}
            <Box component="span" aria-hidden="true" sx={{ fontSize: 19, lineHeight: 1 }}>
                {shown ? '⌃' : '⌄'}
            </Box>
        </Button>
    ) : (
        <>
            {icon && !highlight && <SectionIcon name={icon} />}
            {title}
            {icon && highlight && <SectionIcon name={icon} />}
        </>
    );
    return (
        <Paper
            component="section"
            variant="outlined"
            aria-labelledby={`${id}-title`}
            sx={(theme) => ({
                ...surface,
                ...(highlight
                    ? {
                          overflow: 'hidden',
                          borderColor: alpha(theme.palette.primary.main, 0.18),
                          bgcolor: alpha(theme.palette.primary.main, 0.065),
                      }
                    : {}),
            })}
        >
            {node.label && (
                <Stack
                    direction="row"
                    alignItems="center"
                    spacing={1.5}
                    sx={{ px: highlight ? 2.5 : 2, pt: highlight ? 2.5 : 1.25, pb: 1.25 }}
                >
                    {header}
                </Stack>
            )}
            <Box
                id={`${id}-content`}
                hidden={!shown}
                sx={{ px: 2.5, pb: 2.25, pt: node.label ? 0.5 : 2.25, '&[hidden]': { display: 'none' } }}
            >
                <Grid container spacing={2}>
                    {children}
                </Grid>
            </Box>
        </Paper>
    );
}

type ProductCard = { id: string; name: string; description?: string };

/** Products offered by the tenant (context value `$products`); each card opens /<tenant>/<product>. */
function ProductList({ values }: RenderProps) {
    const products = (values.$products as ProductCard[] | undefined) ?? [];
    const tenant = String(values.$tenant ?? '');
    if (products.length === 0)
        return <Alert severity="warning">No products are available for this tenant.</Alert>;
    return (
        <Grid container spacing={2} component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {products.map((p) => (
                <Grid key={p.id} size={{ xs: 12, sm: 6 }} component="li">
                    <Card
                        variant="outlined"
                        sx={{ ...surface, height: '100%', display: 'flex', flexDirection: 'column' }}
                    >
                        <CardContent sx={{ flexGrow: 1 }}>
                            <Typography variant="h6" component="h2">
                                {p.name}
                            </Typography>
                            {p.description && <Typography color="text.secondary">{p.description}</Typography>}
                        </CardContent>
                        <CardActions>
                            <Button
                                component={Link}
                                href={`/${tenant}/${p.id}`}
                                variant="contained"
                                aria-label={`Select ${p.name}`}
                            >
                                Select
                            </Button>
                        </CardActions>
                    </Card>
                </Grid>
            ))}
        </Grid>
    );
}

function Text({ node, values, as }: RenderProps & { as: 'heading' | 'paragraph' | 'alert' }) {
    if (as === 'heading')
        return (
            <Typography variant="h6" component="h2">
                {fill(node.label ?? '', values)}
            </Typography>
        );
    const text = fill(str(node.text) ?? '', values);
    if (as === 'paragraph') return <Typography>{text}</Typography>;
    return (
        <Alert severity={(str(node.severity) as 'info' | 'success' | 'warning' | 'error') ?? 'info'}>
            {text}
        </Alert>
    );
}

/**
 * Component type → renderer, one per catalogue entry (packages/engine/src/catalogue.ts).
 * TypeScript fails when a catalogue type has no renderer. Screens never import React code.
 */
export const registry: Readonly<Record<ComponentType, Renderer>> = {
    section: (p) => <Section {...p} />,
    group: ({ children }) => (
        <Grid container spacing={2}>
            {children}
        </Grid>
    ),
    heading: (p) => <Text {...p} as="heading" />,
    paragraph: (p) => <Text {...p} as="paragraph" />,
    alert: (p) => <Text {...p} as="alert" />,
    divider: () => <Divider />,
    stat: (p) => <Stat {...p} />,
    'product-list': (p) => <ProductList {...p} />,
    summary: (p) => <Summary {...p} />,
    text: (p) => <InputField {...p} type="text" />,
    textarea: (p) => <InputField {...p} type="text" extra={{ multiline: true, minRows: 3 }} />,
    email: (p) => <InputField {...p} type="email" />,
    number: (p) => <InputField {...p} type="number" />,
    date: (p) => <InputField {...p} type="date" />,
    select: (p) => <SelectField {...p} />,
    radio: (p) => <RadioField {...p} />,
    checkbox: (p) => <ToggleField {...p} kind="checkbox" />,
    switch: (p) => <ToggleField {...p} kind="switch" />,
};
