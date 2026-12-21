import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Button, Card, CardContent, Container, Stack, TextField, Typography } from '@mui/material';
import { readChain } from '@portal/engine';
import { PortalBand, ThemeRoot } from '@portal/ui';
import { config, portalName } from '@/server/access.ts';
import { ROLE_COOKIE } from '@/server/session.ts';

export const dynamic = 'force-dynamic';

/** Demo start: choose tenant and role. A real sign-in replaces this page and session.ts. */
async function start(form: FormData) {
    'use server';
    const tenant = String(form.get('tenant') ?? '');
    const role = String(form.get('role') ?? '');
    const [chain, roles] = await Promise.all([readChain(config, tenant), config.roles()]);
    if (!chain.length || !roles.some((r) => r.id === role)) redirect('/');
    (await cookies()).set(ROLE_COOKIE, role, { httpOnly: true, sameSite: 'lax', path: '/' });
    redirect(`/${tenant}`);
}

export default async function StartPage() {
    const [tenants, roles] = await Promise.all([config.tenants(), config.roles()]);
    const main = tenants.filter((t) => !t.parent);
    const native = { select: { native: true } } as const;
    return (
        <ThemeRoot brand={{}}>
            <Stack sx={{ minHeight: '100dvh' }}>
                <PortalBand name={portalName} as="header" />
                <Container component="main" maxWidth="sm" sx={{ py: 8, flex: 1 }}>
                    <Card variant="outlined" sx={{ boxShadow: 1 }}>
                        <CardContent>
                            <Stack component="form" action={start} spacing={3}>
                                <Typography
                                    component="h1"
                                    sx={{
                                        fontSize: { xs: 28, sm: 32 },
                                        fontWeight: 750,
                                        letterSpacing: '-.035em',
                                    }}
                                >
                                    Select workspace
                                </Typography>
                                <TextField
                                    name="tenant"
                                    label="Tenant"
                                    select
                                    defaultValue={main[0]?.id}
                                    slotProps={native}
                                >
                                    {main.map((t) => {
                                        const subs = tenants.filter((s) => s.parent === t.id);
                                        const name = t.brand.name ?? t.id;
                                        return subs.length ? (
                                            <optgroup key={t.id} label={name}>
                                                <option value={t.id}>{name}</option>
                                                {subs.map((s) => (
                                                    <option key={s.id} value={s.id}>
                                                        {s.brand.name ?? s.id}
                                                    </option>
                                                ))}
                                            </optgroup>
                                        ) : (
                                            <option key={t.id} value={t.id}>
                                                {name}
                                            </option>
                                        );
                                    })}
                                </TextField>
                                <TextField
                                    name="role"
                                    label="Role"
                                    select
                                    defaultValue={roles[0]?.id}
                                    slotProps={native}
                                >
                                    {roles.map((r) => (
                                        <option key={r.id} value={r.id}>
                                            {r.name}
                                        </option>
                                    ))}
                                </TextField>
                                <Button type="submit" variant="contained" size="large">
                                    Open
                                </Button>
                            </Stack>
                        </CardContent>
                    </Card>
                </Container>
                <PortalBand name={portalName} as="footer" />
            </Stack>
        </ThemeRoot>
    );
}
