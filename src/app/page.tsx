import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Button, Card, CardContent, Container, Stack, TextField, Typography } from '@mui/material';
import { effectiveTenant, tenantChain } from '@/core/scope.ts';
import { ROLE_COOKIE } from '@/server/session.ts';
import { source } from '@/server/workspace.ts';
import { ThemeRoot } from '@/ui/ThemeRoot.tsx';

/** Reads config on every request, so a new tenant or product shows without a rebuild. */
export const dynamic = 'force-dynamic';

/** Demo start: pick tenant + product + role. A real sign-in replaces this page and session.ts. */
async function start(form: FormData) {
    'use server';
    const [tenant, product] = String(form.get('workspace') ?? '').split('/');
    const role = String(form.get('role') ?? '');
    const roles = await source.roles();
    if (!tenant || !product || !roles.some((r) => r.id === role)) redirect('/');
    (await cookies()).set(ROLE_COOKIE, role, { httpOnly: true, sameSite: 'lax', path: '/' });
    redirect(`/${tenant}/${product}`);
}

export default async function StartPage() {
    const [tenants, products, roles] = await Promise.all([source.tenants(), source.products(), source.roles()]);
    const choices = tenants.flatMap((t) => {
        const chain = tenantChain(tenants, t.id);
        const { brand, products: offered } = effectiveTenant(chain);
        return products
            .filter((p) => offered.includes(p.id))
            .map((p) => ({ value: `${t.id}/${p.id}`, label: `${brand.name ?? t.id} — ${p.name}` }));
    });
    return (
        <ThemeRoot brand={{}}>
            <Container maxWidth="sm" sx={{ py: 8 }}>
                <Card variant="outlined">
                    <CardContent>
                        <Stack component="form" action={start} spacing={3}>
                            <Typography variant="h4" component="h1">
                                Dynamic Portal
                            </Typography>
                            <TextField name="workspace" label="Tenant and product" select defaultValue={choices[0]?.value} slotProps={{ select: { native: true } }}>
                                {choices.map((c) => (
                                    <option key={c.value} value={c.value}>
                                        {c.label}
                                    </option>
                                ))}
                            </TextField>
                            <TextField name="role" label="Role" select defaultValue={roles[0]?.id} slotProps={{ select: { native: true } }}>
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
        </ThemeRoot>
    );
}
