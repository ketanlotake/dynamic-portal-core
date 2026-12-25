'use client';
import type { ReactNode } from 'react';
import Link from 'next/link';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Alert,
    type AlertColor,
    Avatar,
    Box,
    Button,
    Card,
    CardActions,
    CardContent,
    CardHeader,
    Divider,
    Grid,
    Typography,
    alpha,
} from '@mui/material';
import {
    ExpandMore,
    MailOutline,
    PersonOutline,
    TaskAltOutlined,
    VerifiedUserOutlined,
} from '@mui/icons-material';
import {
    referencedFields,
    fieldPlaceholder,
    type ComponentType,
    type ComponentNode,
    type Values,
} from '@portal/engine';
import {
    InputField,
    RadioField,
    SelectField,
    ToggleField,
    textOrUndefined,
    type ComponentRendererProps,
} from './InputFields.tsx';

type ComponentRenderer = (props: ComponentRendererProps) => ReactNode;

/** `width` → responsive grid size; phones always get the full row. */
const gridColumns = { full: 12, half: 6, third: 4, quarter: 3 } as const;
export function gridSize(node: ComponentNode) {
    const w = gridColumns[(node.width as keyof typeof gridColumns) ?? 'full'] ?? 12;
    return { xs: 12, sm: w >= 6 ? 12 : 6, md: w };
}

/** `{{field}}` → current value (form data, saved data or $tenant / $product). */
const replacePlaceholders = (text: string, values: Values) =>
    text.replace(fieldPlaceholder, (_, key: string) => formatValue(values[key]));

function formatValue(value: unknown): string {
    if (value === undefined || value === null || value === '') return '—';
    if (value === true) return 'Yes';
    if (value === false) return 'No';
    if (typeof value === 'number') return value.toLocaleString();
    return String(value);
}

function Summary({ node, values }: ComponentRendererProps) {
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
                        {formatValue(values[field])}
                    </Typography>
                </Box>
            ))}
        </Box>
    );
}

const sectionIcons = {
    person: PersonOutline,
    mail: MailOutline,
    shield: VerifiedUserOutlined,
    check: TaskAltOutlined,
};

/** Card with optional icon; `collapsible` = accordion, `highlight` = tinted. Styling comes from the theme. */
function Section({ node, children }: ComponentRendererProps) {
    const Icon = sectionIcons[node.icon as keyof typeof sectionIcons];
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
function ProductList({ values }: ComponentRendererProps) {
    const products = (values.$products as ProductCard[] | undefined) ?? [];
    const tenant = String(values.$tenant ?? '');
    if (products.length === 0)
        return <Alert severity="warning">No products are available for this tenant.</Alert>;
    return (
        <Grid container spacing={2} component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {products.map((p) => (
                <Grid key={p.id} size={{ xs: 12, sm: 6 }} component="li">
                    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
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

/**
 * Component type → renderer, one per catalogue entry (packages/engine/src/component-catalogue.ts).
 * TypeScript fails when a catalogue type has no renderer. Screens never import React code.
 */
export const componentRegistry: Readonly<Record<ComponentType, ComponentRenderer>> = {
    section: (p) => <Section {...p} />,
    group: ({ children }) => (
        <Grid container spacing={2}>
            {children}
        </Grid>
    ),
    heading: ({ node, values }) => (
        <Typography variant="h6" component="h2">
            {replacePlaceholders(node.label ?? '', values)}
        </Typography>
    ),
    paragraph: ({ node, values }) => (
        <Typography>{replacePlaceholders(textOrUndefined(node.text) ?? '', values)}</Typography>
    ),
    alert: ({ node, values }) => (
        <Alert severity={(node.severity as AlertColor | undefined) ?? 'info'}>
            {replacePlaceholders(textOrUndefined(node.text) ?? '', values)}
        </Alert>
    ),
    divider: () => <Divider />,
    stat: ({ node, values }) => {
        const text = textOrUndefined(node.text) ?? '';
        const empty = referencedFields(text).some((f) => values[f] == null || values[f] === '');
        return (
            <Box sx={{ p: 2, borderRadius: 1, bgcolor: 'background.paper' }}>
                <Typography variant="body2" color="text.secondary">
                    {node.label}
                </Typography>
                <Typography variant="h5" component="p" role="status">
                    {empty ? (textOrUndefined(node.empty) ?? '—') : replacePlaceholders(text, values)}
                </Typography>
            </Box>
        );
    },
    'product-list': (p) => <ProductList {...p} />,
    summary: (p) => <Summary {...p} />,
    text: (p) => <InputField {...p} />,
    textarea: (p) => <InputField {...p} />,
    email: (p) => <InputField {...p} />,
    number: (p) => <InputField {...p} />,
    date: (p) => <InputField {...p} />,
    select: (p) => <SelectField {...p} />,
    radio: (p) => <RadioField {...p} />,
    checkbox: (p) => <ToggleField {...p} />,
    switch: (p) => <ToggleField {...p} />,
};
