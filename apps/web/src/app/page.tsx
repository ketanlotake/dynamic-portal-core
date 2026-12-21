import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Button, Card, CardContent, Container, Stack, TextField, Typography } from '@mui/material';
import { inherit, tenantChain } from '@portal/engine';
import { ThemeRoot } from '@portal/ui';
import { config } from '@/server/access.ts';
import { ROLE_COOKIE } from '@/server/session.ts';

export const dynamic = 'force-dynamic';

/** Demo start: choose tenant, product and role. A real sign-in replaces this page and session.ts. */
async function start(form: FormData) {
    'use server';
    const tenant = String(form.get('tenant') ?? '');
    const product = String(form.get('product') ?? '');
    const role = String(form.get('role') ?? '');
    const [tenants, roles] = await Promise.all([config.tenants(), config.roles()]);
    const chain = tenantChain(tenants, tenant);
    if (!chain.length || !roles.some((r) => r.id === role)) redirect('/');
    const offered = inherit(chain).products;
    (await cookies()).set(ROLE_COOKIE, role, { httpOnly: true, sameSite: 'lax', path: '/' });
    redirect(`/${tenant}/${offered.includes(product) ? product : offered[0]}`);
}

export default async function StartPage() {
    const [tenants, products, roles] = await Promise.all([
        config.tenants(),
        config.products(),
        config.roles(),
    ]);
    const main = tenants.filter((t) => !t.parent);
    const native = { select: { native: true } } as const;
    return (
        <ThemeRoot brand={{}}>
            <Container component="main" maxWidth="sm" sx={{ py: 8 }}>
                <Card variant="outlined">
                    <CardContent>
                        <Stack component="form" action={start} spacing={3}>
                            <Typography variant="h4" component="h1">
                                Insurance Portal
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
                                name="product"
                                label="Product"
                                select
                                defaultValue={products[0]?.id}
                                slotProps={native}
                                helperText="If the tenant does not offer it, its first product opens."
                            >
                                {products.map((p) => (
                                    <option key={p.id} value={p.id}>
                                        {p.name}
                                    </option>
                                ))}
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
        </ThemeRoot>
    );
}
