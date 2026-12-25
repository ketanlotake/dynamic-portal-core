import { notFound, redirect } from 'next/navigation';
import { configSource } from '@/server/screen-access.ts';

export const dynamic = 'force-dynamic';

/** "/" opens a tenant's home screen directly: PORTAL_TENANT, else the first main tenant. */
export default async function StartPage() {
    const tenant = process.env.PORTAL_TENANT ?? (await configSource.listTenants()).find((t) => !t.parent)?.id;
    if (!tenant) notFound();
    redirect(`/${tenant}`);
}
