'use client';
import Link from 'next/link';
import { startTransition, type ReactNode } from 'react';
import { AppBar, Avatar, Box, Button, Chip, Container, Toolbar, Typography } from '@mui/material';
import type { Brand, MenuItem, Product } from '@portal/engine';
import { ThemeRoot } from './ThemeRoot.tsx';

/**
 * Page frame: tenant brand, menu built from screen definitions and the selected product only.
 * "Change product" returns to the tenant's product selection screen. A band in the brand colour
 * with the portal name runs along the top and bottom. Focused screens (a task) show only Home and
 * the user instead of the menu.
 */
export function Shell({
    portal,
    user,
    focused = false,
    brand,
    tenant,
    product,
    menu,
    openFresh,
    current,
    children,
}: {
    /** Portal name in the top and bottom bands. */
    portal: string;
    /** Who is signed in. */
    user: string;
    /** Screen `layout: "focused"`. */
    focused?: boolean;
    brand: Brand;
    tenant: string;
    /** Selected product; undefined on tenant-level screens. */
    product?: Pick<Product, 'id' | 'name'>;
    menu: MenuItem[];
    /** Opens a `fresh` menu entry without the work in progress. */
    openFresh?: (screen: string) => Promise<void>;
    current?: string;
    children: ReactNode;
}) {
    return (
        <ThemeRoot brand={brand}>
            <Band text={portal} top />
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
                                    {...(m.fresh && openFresh
                                        ? { onClick: () => startTransition(() => openFresh(m.id)) }
                                        : { component: Link, href: `/${tenant}/${product.id}/${m.id}` })}
                                    color="inherit"
                                    aria-current={m.id === current ? 'page' : undefined}
                                    sx={{ fontWeight: m.id === current ? 700 : 400 }}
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
                        <Avatar
                            aria-label={`Signed in as ${user}`}
                            sx={{ width: 36, height: 36, fontSize: 13 }}
                        >
                            {user.slice(0, 2).toUpperCase()}
                        </Avatar>
                        {product && !focused && (
                            <Button component={Link} href={`/${tenant}`} color="inherit" size="small">
                                Change product
                            </Button>
                        )}
                        {!focused && (
                            <Button component={Link} href="/" color="inherit" size="small">
                                Switch tenant
                            </Button>
                        )}
                    </Box>
                </Toolbar>
            </AppBar>
            <Container component="main" sx={{ py: 4, minHeight: '70dvh' }}>
                {children}
            </Container>
            <Band text={portal} />
        </ThemeRoot>
    );
}

function Band({ text, top = false }: { text: string; top?: boolean }) {
    return (
        <Box
            component={top ? 'header' : 'footer'}
            sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', px: 3, py: 2 }}
        >
            <Typography variant={top ? 'h6' : 'body2'}>{text}</Typography>
        </Box>
    );
}
