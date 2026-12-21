'use client';
import type { ReactNode } from 'react';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import type { Brand } from '@/core/schema.ts';

/** Tenant brand (from tenants.json, inherited down sub-tenants) → MUI theme. */
export function ThemeRoot({ brand, children }: { brand: Brand; children: ReactNode }) {
    const theme = createTheme({
        palette: {
            primary: { main: brand.primary ?? '#1f4e79' },
            secondary: { main: brand.secondary ?? '#5c6b7a' },
            background: { default: '#f6f7f9' },
        },
        shape: { borderRadius: brand.radius ?? 8 },
        typography: { fontFamily: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
    });
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            {children}
        </ThemeProvider>
    );
}
