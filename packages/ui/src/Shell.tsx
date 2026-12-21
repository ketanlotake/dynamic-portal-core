'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppBar, Box, Button, Chip, Container, Toolbar, Typography } from '@mui/material';
import type { Brand, MenuItem, Product } from '@portal/engine';
import { ThemeRoot } from './ThemeRoot.tsx';

/**
 * Page frame: tenant brand, menu built from screen definitions and the selected product only.
 * "Change product" returns to the tenant's product selection screen.
 */
export function Shell({
    brand,
    tenant,
    product,
    menu,
    current,
    children,
}: {
    brand: Brand;
    tenant: string;
    /** Selected product; undefined on tenant-level screens. */
    product?: Pick<Product, 'id' | 'name'>;
    menu: MenuItem[];
    current?: string;
    children: ReactNode;
}) {
    return (
        <ThemeRoot brand={brand}>
            <AppBar position="static" elevation={0}>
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
                            menu.map((m) => (
                                <Button
                                    key={m.id}
                                    component={Link}
                                    href={`/${tenant}/${product.id}/${m.id}`}
                                    color="inherit"
                                    aria-current={m.id === current ? 'page' : undefined}
                                    sx={{ fontWeight: m.id === current ? 700 : 400 }}
                                >
                                    {m.label}
                                </Button>
                            ))}
                    </Box>
                    <Box sx={{ display: 'flex', gap: 1 }}>
                        {product && (
                            <Button component={Link} href={`/${tenant}`} color="inherit" size="small">
                                Change product
                            </Button>
                        )}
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
