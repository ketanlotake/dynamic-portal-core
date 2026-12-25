'use client';
import Link from 'next/link';
import { startTransition, type ReactNode } from 'react';
import { AppBar, Box, Button, Chip, Container, Toolbar, Typography } from '@mui/material';
import type { Brand, MenuItem, Product } from '@portal/engine';
import { TenantThemeProvider } from './TenantThemeProvider.tsx';

/**
 * Page frame: tenant brand, menu (config/menu.json) and the selected product only.
 * "Change product" returns to the tenant's product selection screen. A banner in the brand colour
 * with the portal name runs along the top and bottom. Focused screens (a task) show only Home
 * instead of the menu.
 */
export function PageLayout({
    portalName,
    focused = false,
    brand,
    tenant,
    product,
    menu,
    startNewWork,
    currentScreenId,
    children,
}: {
    /** Portal name in the top and bottom banners. */
    portalName: string;
    /** Screen `layout: "focused"`. */
    focused?: boolean;
    brand: Brand;
    tenant: string;
    /** Selected product; undefined on tenant-level screens. */
    product?: Pick<Product, 'id' | 'name'>;
    menu: MenuItem[];
    /** Opens a `fresh` menu entry without the work in progress. */
    startNewWork?: (screen: string) => Promise<void>;
    currentScreenId?: string;
    children: ReactNode;
}) {
    return (
        <TenantThemeProvider brand={brand}>
            <PortalBanner text={portalName} top />
            <AppBar
                position="static"
                elevation={0}
                color="inherit"
                sx={{ borderBottom: 1, borderColor: 'divider' }}
            >
                <Toolbar sx={{ gap: 1, flexWrap: 'wrap' }}>
                    <Typography variant="h6" component="div" sx={{ mr: 1 }}>
                        {brand.logoText ?? brand.name ?? tenant}
                    </Typography>
                    {product && (
                        <Chip
                            label={product.name}
                            size="small"
                            sx={{ mr: 2, color: 'inherit', borderColor: 'currentColor' }}
                            variant="outlined"
                        />
                    )}
                    <Box
                        component="nav"
                        aria-label="Main"
                        sx={{ display: 'flex', gap: 1, flexGrow: 1, flexWrap: 'wrap' }}
                    >
                        {product &&
                            !focused &&
                            menu.map((m) => (
                                <Button
                                    key={m.id}
                                    {...(m.fresh && startNewWork
                                        ? { onClick: () => startTransition(() => startNewWork(m.id)) }
                                        : { component: Link, href: `/${tenant}/${product.id}/${m.id}` })}
                                    color="inherit"
                                    aria-current={m.id === currentScreenId ? 'page' : undefined}
                                    sx={{ fontWeight: m.id === currentScreenId ? 700 : 400 }}
                                >
                                    {m.label}
                                </Button>
                            ))}
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        {focused && product && (
                            <Button
                                component={Link}
                                href={`/${tenant}/${product.id}`}
                                color="inherit"
                                size="small"
                            >
                                Home
                            </Button>
                        )}
                        {product && !focused && (
                            <Button component={Link} href={`/${tenant}`} color="inherit" size="small">
                                Change product
                            </Button>
                        )}
                    </Box>
                </Toolbar>
            </AppBar>
            <Container component="main" sx={{ py: 4, minHeight: '70dvh' }}>
                {children}
            </Container>
            <PortalBanner text={portalName} />
        </TenantThemeProvider>
    );
}

function PortalBanner({ text, top = false }: { text: string; top?: boolean }) {
    return (
        <Box
            component={top ? 'header' : 'footer'}
            sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', px: 3, py: 2 }}
        >
            <Typography variant={top ? 'h6' : 'body2'}>{text}</Typography>
        </Box>
    );
}
