'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppBar, Box, Button, Container, Toolbar, Typography } from '@mui/material';
import type { Brand, MenuItem, Product } from '@portal/engine';
import { ThemeRoot } from './ThemeRoot.tsx';

/** Page frame: tenant brand, menu built from screen definitions, product switcher. */
export function Shell({
    brand,
    tenant,
    product,
    products,
    menu,
    current,
    children,
}: {
    brand: Brand;
    tenant: string;
    product: string;
    products: Product[];
    menu: MenuItem[];
    current?: string;
    children: ReactNode;
}) {
    return (
        <ThemeRoot brand={brand}>
            <AppBar position="static" elevation={0}>
                <Toolbar sx={{ gap: 1, flexWrap: 'wrap' }}>
                    <Typography variant="h6" component="div" sx={{ mr: 2 }}>
                        {brand.logoText ?? brand.name ?? tenant}
                    </Typography>
                    <Box
                        component="nav"
                        aria-label="Main"
                        sx={{ display: 'flex', gap: 1, flexGrow: 1, flexWrap: 'wrap' }}
                    >
                        {menu.map((m) => (
                            <Button
                                key={m.id}
                                component={Link}
                                href={`/${tenant}/${product}/${m.id}`}
                                color="inherit"
                                aria-current={m.id === current ? 'page' : undefined}
                                sx={{ fontWeight: m.id === current ? 700 : 400 }}
                            >
                                {m.label}
                            </Button>
                        ))}
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                        {products.map((p) => (
                            <Button
                                key={p.id}
                                component={Link}
                                href={`/${tenant}/${p.id}`}
                                color="inherit"
                                variant={p.id === product ? 'outlined' : 'text'}
                                size="small"
                            >
                                {p.name}
                            </Button>
                        ))}
                        <Button component={Link} href="/" color="inherit" size="small">
                            Switch tenant
                        </Button>
                    </Box>
                </Toolbar>
            </AppBar>
            <Container component="main" maxWidth="md" sx={{ py: 4 }}>
                {children}
            </Container>
        </ThemeRoot>
    );
}
