'use client';
import { useMemo, type ReactNode } from 'react';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import type { Brand } from '@portal/engine';

/**
 * Tenant brand (inherited down sub-tenants) → one MUI theme. Every colour, the corner radius and
 * the font come from the brand, with neutral defaults; screens never carry styles of their own.
 */
export function brandTheme(brand: Brand) {
    const primary = brand.primary ?? '#2453a6';
    return createTheme({
        palette: {
            contrastThreshold: 4.5,
            primary: { main: primary },
            secondary: { main: brand.secondary ?? '#526074' },
            background: { default: brand.background ?? '#f4f6fa', paper: brand.surface ?? '#ffffff' },
            text: { primary: brand.text ?? '#172033', secondary: brand.mutedText ?? '#526074' },
            divider: brand.border ?? '#e5e9f0',
        },
        shape: { borderRadius: brand.radius ?? 8 },
        typography: {
            fontFamily:
                brand.fontFamily ?? '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif',
            // Enterprise text styles: bold, tight page titles; semi-bold card and section titles.
            h4: {
                fontSize: 'clamp(1.75rem, 1.4rem + 1.2vw, 2.25rem)',
                fontWeight: 750,
                letterSpacing: '-.035em',
                lineHeight: 1.2,
            },
            h6: { fontWeight: 650, fontSize: '1.0625rem' },
            button: { fontWeight: 600 },
        },
        components: {
            MuiCssBaseline: { styleOverrides: { a: { color: primary } } },
            // Enterprise card surface: white paper, thin line, soft shadow (outlined cards and sections).
            MuiPaper: {
                styleOverrides: {
                    outlined: ({ theme }) => ({
                        borderColor: theme.palette.divider,
                        boxShadow: theme.shadows[1],
                    }),
                },
            },
            MuiButton: {
                defaultProps: { disableElevation: true },
                styleOverrides: { root: { textTransform: 'none', minHeight: 44, fontWeight: 600 } },
            },
            MuiButtonBase: {
                styleOverrides: {
                    root: { '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: 2 } },
                },
            },
            MuiTextField: { defaultProps: { size: 'small' } },
            MuiFormControl: { defaultProps: { size: 'small' } },
        },
    });
}

export function ThemeRoot({ brand, children }: { brand: Brand; children: ReactNode }) {
    const theme = useMemo(() => brandTheme(brand), [brand]);
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            {children}
        </ThemeProvider>
    );
}
