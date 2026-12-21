'use client';
import { useEffect, useRef, type ReactNode } from 'react';
import { Box, Container, Typography, alpha } from '@mui/material';
import type { Progress } from '@portal/engine';

/** Card surface used by sections and panels. */
export const surface = {
    borderRadius: 1,
    borderColor: 'divider',
    bgcolor: 'background.paper',
    boxShadow: 1,
} as const;

const paths = {
    person: (
        <>
            <circle cx="12" cy="7" r="4" />
            <path d="M4 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2" />
        </>
    ),
    people: (
        <>
            <circle cx="9" cy="8" r="3.5" />
            <path d="M2 21v-2a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v2M16 5a4 4 0 0 1 0 8M18 15a5 5 0 0 1 4 5v1" />
        </>
    ),
    agent: <path d="M4 14v-3a8 8 0 0 1 16 0v3M4 13H3v5h4v-5H4M20 13h1v5h-4v-5h3M20 18a3 3 0 0 1-3 3h-4" />,
    payment: (
        <>
            <rect x="2.5" y="5" width="19" height="14" rx="2" />
            <path d="M3 9h18M6 15h4" />
        </>
    ),
    shield: (
        <>
            <path d="m12 2 9 4v6c0 5-4 8-9 10-5-2-9-5-9-10V6l9-4Z" />
            <path d="m8 12 3 3 5-6" />
        </>
    ),
    mail: (
        <>
            <rect x="2.5" y="5" width="19" height="14" rx="2" />
            <path d="m3 7 9 6 9-6" />
        </>
    ),
    document: (
        <>
            <path d="M6 2h8l4 4v16H6Z" />
            <path d="M14 2v4h4M9 12h6M9 16h6" />
        </>
    ),
    check: (
        <>
            <circle cx="12" cy="12" r="9" />
            <path d="m8 12 3 3 5-6" />
        </>
    ),
} as const;

export type IconName = keyof typeof paths;

/** Section icon: line drawing on a tinted square in the brand colour. */
export function SectionIcon({ name }: { name: IconName }) {
    return (
        <Box
            component="span"
            aria-hidden="true"
            sx={(theme) => ({
                width: 44,
                height: 40,
                flexShrink: 0,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 1,
                bgcolor: alpha(theme.palette.primary.main, 0.08),
                color: 'primary.main',
            })}
        >
            <svg
                width="25"
                height="25"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                {paths[name]}
            </svg>
        </Box>
    );
}

/** Screen title, subtitle, business code and progress. Focus moves to the title on each screen. */
export function ScreenHeader({
    title,
    subtitle,
    code,
    progress,
}: {
    title: string;
    subtitle?: string;
    code?: string;
    progress?: Progress;
}) {
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => heading.current?.focus(), [title]);
    return (
        <Box>
            <Typography
                ref={heading}
                tabIndex={-1}
                component="h1"
                sx={{
                    fontSize: { xs: 28, sm: 36 },
                    fontWeight: 750,
                    letterSpacing: '-.035em',
                    lineHeight: 1.2,
                    outline: 'none',
                }}
            >
                {title}
            </Typography>
            {(subtitle || code) && (
                <Typography color="text.secondary" sx={{ mt: 0.75, fontSize: { xs: 14, sm: 16 } }}>
                    {subtitle}
                    {code && (
                        <Box component="span" sx={{ ml: subtitle ? 1 : 0, fontSize: 12, opacity: 0.8 }}>
                            {code}
                        </Box>
                    )}
                </Typography>
            )}
            {progress && <ProgressIndicator progress={progress} />}
        </Box>
    );
}

/** Numbered steps with lines between them; done steps show a tick. Display only. */
export function ProgressIndicator({ progress }: { progress: Progress }) {
    const { steps, current, label } = progress;
    return (
        <Box
            component="ol"
            aria-label={label}
            sx={{
                listStyle: 'none',
                px: 0,
                py: { xs: 2, sm: 3 },
                m: 0,
                display: 'flex',
                alignItems: 'center',
                gap: { xs: 1, sm: 2 },
            }}
        >
            {steps.map((step, index) => {
                const status =
                    index + 1 < current ? 'completed' : index + 1 === current ? 'current' : 'pending';
                const lit = status !== 'pending';
                return (
                    <Box
                        component="li"
                        key={step}
                        aria-current={status === 'current' ? 'step' : undefined}
                        aria-label={`${step}: ${status}`}
                        sx={{
                            minWidth: 0,
                            display: 'flex',
                            alignItems: 'center',
                            gap: { xs: 0.75, sm: 1.25 },
                            flex: index < steps.length - 1 ? 1 : '0 1 auto',
                        }}
                    >
                        <Box
                            component="span"
                            aria-hidden="true"
                            sx={{
                                display: 'grid',
                                placeItems: 'center',
                                width: 32,
                                height: 32,
                                flexShrink: 0,
                                borderRadius: '50%',
                                bgcolor: lit ? 'primary.main' : 'action.disabledBackground',
                                color: lit ? 'primary.contrastText' : 'text.secondary',
                                fontWeight: 600,
                            }}
                        >
                            {status === 'completed' ? '✓' : index + 1}
                        </Box>
                        <Typography
                            component="span"
                            sx={{
                                color: status === 'current' ? 'primary.main' : 'text.secondary',
                                fontWeight: status === 'current' ? 650 : 400,
                                fontSize: { xs: 11, sm: 14 },
                                overflowWrap: 'anywhere',
                            }}
                        >
                            {step}
                        </Typography>
                        {index < steps.length - 1 && (
                            <Box
                                aria-hidden="true"
                                sx={{
                                    height: '1px',
                                    flex: 1,
                                    minWidth: 4,
                                    bgcolor: status === 'completed' ? 'primary.main' : 'divider',
                                }}
                            />
                        )}
                    </Box>
                );
            })}
        </Box>
    );
}

/** Buttons under a form: a line above, right-aligned. */
export function ActionBar({ children }: { children: ReactNode }) {
    return (
        <Box
            sx={{
                mt: 1,
                pt: 2,
                borderTop: 1,
                borderColor: 'divider',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'flex-end',
                alignItems: 'center',
                gap: 1.5,
                '& .MuiButton-root': { px: 3 },
            }}
        >
            {children}
        </Box>
    );
}

/** Portal band at the top and bottom of every page, in the brand colour. */
export function PortalBand({ name, as }: { name: string; as: 'header' | 'footer' }) {
    return (
        <Box component={as} sx={{ bgcolor: 'primary.main', color: 'primary.contrastText' }}>
            <Container maxWidth="xl" sx={{ py: 2 }}>
                <Typography
                    variant={as === 'header' ? 'h6' : 'body2'}
                    sx={{ fontWeight: as === 'header' ? 750 : 400 }}
                >
                    {name}
                </Typography>
            </Container>
        </Box>
    );
}
