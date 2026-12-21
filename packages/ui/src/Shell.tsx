'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { Box, Button, Container, Link as MuiLink, Stack, Toolbar, Typography } from '@mui/material';
import type { Brand, MenuItem, Product } from '@portal/engine';
import { PortalBand } from './frame.tsx';
import { ThemeRoot } from './ThemeRoot.tsx';

export type ShellProps = {
    /** Portal name in the top and bottom bands (PORTAL_NAME). */
    portal: string;
    brand: Brand;
    tenant: string;
    /** Selected product; undefined on tenant-level screens. */
    product?: Pick<Product, 'id' | 'name'>;
    /** Who is signed in (shown in the header). */
    user: string;
    menu: MenuItem[];
    current?: string;
    /** standard: header with menu. focused: slim header for a task (screen `layout`). */
    layout?: 'standard' | 'focused';
    children: ReactNode;
};

/**
 * Page frame: portal band, tenant header (brand name · product, user, change product, switch
 * tenant), the menu from config/menu.json, the page, portal band. Focused screens get a slim header
 * with only a way home, the tenant name and the user.
 */
export function Shell(props: ShellProps) {
    const { portal, brand, children } = props;
    return (
        <ThemeRoot brand={brand}>
            <Box sx={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
                <PortalBand name={portal} as="header" />
                <Box sx={{ flex: 1, bgcolor: 'background.default', color: 'text.primary' }}>
                    {props.layout === 'focused' ? (
                        <FocusedFrame {...props}>{children}</FocusedFrame>
                    ) : (
                        <StandardFrame {...props}>{children}</StandardFrame>
                    )}
                </Box>
                <PortalBand name={portal} as="footer" />
            </Box>
        </ThemeRoot>
    );
}

const bar = { bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' } as const;

function StandardFrame({ brand, tenant, product, user, menu, current, children }: ShellProps) {
    const [open, setOpen] = useState(true);
    const name = brand.logoText ?? brand.name ?? tenant;
    return (
        <>
            <Box sx={bar}>
                <Toolbar sx={{ gap: 2, flexWrap: 'wrap' }}>
                    {product && menu.length > 0 && (
                        <Button
                            onClick={() => setOpen((o) => !o)}
                            aria-expanded={open}
                            aria-controls="main-nav"
                        >
                            Menu
                        </Button>
                    )}
                    <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
                        {product ? `${name} · ${product.name}` : name}
                    </Typography>
                    <Typography variant="body2">{user}</Typography>
                    {product && (
                        <Button component={Link} href={`/${tenant}`}>
                            Change product
                        </Button>
                    )}
                    <Button component={Link} href="/">
                        Switch tenant
                    </Button>
                </Toolbar>
            </Box>
            <Container maxWidth="lg" sx={{ py: 3 }}>
                {product && open && menu.length > 0 && (
                    <Stack
                        component="nav"
                        id="main-nav"
                        aria-label="Main"
                        direction="row"
                        spacing={2}
                        sx={{ mb: 3, flexWrap: 'wrap' }}
                    >
                        {menu.map((m) => (
                            <MuiLink
                                key={m.id}
                                component={Link}
                                href={`/${tenant}/${product.id}/${m.id}`}
                                aria-current={m.id === current ? 'page' : undefined}
                                sx={{ fontWeight: m.id === current ? 650 : 400 }}
                            >
                                {m.label}
                            </MuiLink>
                        ))}
                    </Stack>
                )}
                <Box component="main">{children}</Box>
            </Container>
        </>
    );
}

function FocusedFrame({ brand, tenant, product, user, children }: ShellProps) {
    const name = brand.logoText ?? brand.name ?? tenant;
    return (
        <>
            <Box
                sx={{
                    ...bar,
                    px: { xs: 2, sm: 4 },
                    py: 1.5,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 2,
                }}
            >
                <MuiLink
                    component={Link}
                    href={product ? `/${tenant}/${product.id}` : `/${tenant}`}
                    underline="none"
                >
                    Home
                </MuiLink>
                <Stack direction="row" alignItems="center" spacing={1.5} sx={{ minWidth: 0 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
                        {product ? `${name} · ${product.name}` : name}
                    </Typography>
                    <Box
                        component="span"
                        aria-label={`Signed in as ${user}`}
                        sx={{
                            width: 36,
                            height: 36,
                            borderRadius: '50%',
                            bgcolor: 'action.selected',
                            flexShrink: 0,
                            display: 'grid',
                            placeItems: 'center',
                            fontSize: 13,
                            fontWeight: 600,
                        }}
                    >
                        {user.slice(0, 2).toUpperCase()}
                    </Box>
                </Stack>
            </Box>
            <Container
                component="main"
                maxWidth="xl"
                sx={{ py: { xs: 3, sm: 4 }, px: { xs: 2, sm: 4, lg: 6 } }}
            >
                {children}
            </Container>
        </>
    );
}
