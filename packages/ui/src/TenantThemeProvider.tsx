'use client';
import { useMemo, type ReactNode } from 'react';
import { CssBaseline, ThemeProvider, alpha, createTheme } from '@mui/material';
import type { Brand } from '@portal/engine';

/**
 * Tenant brand (inherited down sub-tenants) → one MUI theme. All styling lives here, as defaults
 * and component overrides, so components and screens carry no styles of their own.
 */
function createTenantTheme(brand: Brand) {
    const primary = brand.primary ?? '#2453a6';
    const tint = alpha(primary, 0.08);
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
            // Page title, card title, key figure.
            h4: {
                fontSize: 'clamp(1.75rem, 1.4rem + 1.2vw, 2.25rem)',
                fontWeight: 750,
                letterSpacing: '-.035em',
            },
            h6: { fontWeight: 650, fontSize: '1.0625rem' },
            h5: { fontWeight: 750, letterSpacing: '-.04em', fontSize: '2rem' },
            button: { fontWeight: 600, textTransform: 'none' },
        },
        components: {
            MuiCssBaseline: { styleOverrides: { a: { color: primary } } },
            MuiButton: {
                defaultProps: { disableElevation: true },
                styleOverrides: { root: { minHeight: 44, paddingInline: 24 } },
            },
            MuiButtonBase: {
                styleOverrides: {
                    root: { '&.Mui-focusVisible': { outline: '2px solid currentColor', outlineOffset: 2 } },
                },
            },
            MuiTextField: { defaultProps: { size: 'small' } },
            MuiFormControl: { defaultProps: { size: 'small' } },
            // Cards and sections: white paper, thin line, soft shadow.
            MuiPaper: {
                styleOverrides: {
                    outlined: ({ theme }) => ({
                        borderColor: theme.palette.divider,
                        boxShadow: theme.shadows[1],
                    }),
                },
            },
            MuiCard: { defaultProps: { variant: 'outlined' } },
            MuiCardHeader: {
                defaultProps: { titleTypographyProps: { variant: 'h6' } },
                styleOverrides: { root: { paddingBottom: 8 } },
            },
            MuiAccordion: {
                defaultProps: { variant: 'outlined', disableGutters: true },
                styleOverrides: {
                    root: { borderRadius: brand.radius ?? 8, '&::before': { display: 'none' } },
                },
            },
            // Icon square before a card title.
            MuiAvatar: {
                styleOverrides: { rounded: { width: 44, height: 40, backgroundColor: tint, color: primary } },
            },
            MuiContainer: { defaultProps: { maxWidth: 'lg' } },
        },
    });
}

export function TenantThemeProvider({ brand, children }: { brand: Brand; children: ReactNode }) {
    const theme = useMemo(() => createTenantTheme(brand), [brand]);
    return (
        <ThemeProvider theme={theme}>
            <CssBaseline />
            {children}
        </ThemeProvider>
    );
}
