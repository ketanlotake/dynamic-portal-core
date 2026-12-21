'use client';
import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Controller } from 'react-hook-form';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Avatar,
    CardHeader,
    alpha,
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
    Typography,
} from '@mui/material';
import {
    ExpandMore,
    MailOutline,
    PersonOutline,
    TaskAltOutlined,
    VerifiedUserOutlined,
} from '@mui/icons-material';
import { compute, fieldsRead, type Component, type ComponentType, type Option } from '@portal/engine';
import { useScreen, type Values } from './context.tsx';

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
                        // Keep the label up while options reload, so it never covers the value.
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
        <Box
            component="dl"
            sx={{
                m: 0,
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: '1fr 2fr' },
                columnGap: 2,
                '& dt, & dd': { m: 0, py: 1, borderBottom: 1, borderColor: 'divider' },
            }}
        >
            {items.map(({ field, label }) => (
                <Box key={field} sx={{ display: 'contents' }}>
                    <Typography component="dt" color="text.secondary">
                        {label}
                    </Typography>
                    <Typography component="dd" sx={{ m: 0, fontWeight: 500 }}>
                        {display(values[field])}
                    </Typography>
                </Box>
            ))}
        </Box>
    );
}

const icons = {
    person: PersonOutline,
    mail: MailOutline,
    shield: VerifiedUserOutlined,
    check: TaskAltOutlined,
};

/** Card with optional icon; `collapsible` = accordion, `highlight` = tinted. Styling comes from the theme. */
function Section({ node, children }: RenderProps) {
    const Icon = icons[node.icon as keyof typeof icons];
    const header = node.label && (
        <CardHeader
            avatar={
                Icon && (
                    <Avatar variant="rounded">
                        <Icon />
                    </Avatar>
                )
            }
            title={node.label}
            sx={node.collapsible ? { p: 0 } : undefined}
        />
    );
    const body = (
        <Grid container spacing={2}>
            {children}
        </Grid>
    );
    if (node.collapsible)
        return (
            <Accordion defaultExpanded component="section">
                <AccordionSummary expandIcon={<ExpandMore />}>{header}</AccordionSummary>
                <AccordionDetails>{body}</AccordionDetails>
            </Accordion>
        );
    return (
        <Card
            component="section"
            aria-label={node.label}
            sx={
                node.variant === 'highlight'
                    ? (t) => ({ bgcolor: alpha(t.palette.primary.main, 0.065) })
                    : undefined
            }
        >
            {header}
            <CardContent sx={{ pt: node.label ? 0 : undefined }}>{body}</CardContent>
        </Card>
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
                        sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}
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
    stat: ({ node, values }) => {
        const text = str(node.text) ?? '';
        const empty = fieldsRead(text).some((f) => values[f] == null || values[f] === '');
        return (
            <Box sx={{ p: 2, borderRadius: 1, bgcolor: 'background.paper' }}>
                <Typography variant="body2" color="text.secondary">
                    {node.label}
                </Typography>
                <Typography variant="h5" component="p" role="status">
                    {empty ? (str(node.empty) ?? '—') : fill(text, values)}
                </Typography>
            </Box>
        );
    },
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
