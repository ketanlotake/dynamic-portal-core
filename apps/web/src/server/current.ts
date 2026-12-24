import 'server-only';
import { cookies } from 'next/headers';
import { backend, type Instance } from './backend.ts';

/**
 * The work in progress of this browser, one per tenant and product. Its data is in the backend; the
 * browser holds only an http-only cookie that says which instance it is, so no id is in a URL,
 * request body or response.
 */
const nameOf = (tenant: string, product: string) => `portal-work.${tenant}.${product}`;

export async function currentInstance(tenant: string, product: string): Promise<Instance | undefined> {
    const id = (await cookies()).get(nameOf(tenant, product))?.value;
    const found = id ? await backend.getInstance(id) : undefined;
    return found?.tenant === tenant && found.product === product ? found : undefined;
}

/** Finished work is only for screens that need it; any other screen starts new work. */
export const instanceFor = (screen: { needsInstance: boolean }, instance: Instance | undefined) =>
    instance?.finalScreen && !screen.needsInstance ? undefined : instance;

export async function setCurrentInstance(tenant: string, product: string, id: string) {
    (await cookies()).set(nameOf(tenant, product), id, { httpOnly: true, sameSite: 'lax', path: '/' });
}

/** The next screen starts empty. The saved data stays in the backend. */
export async function leaveCurrentInstance(tenant: string, product: string) {
    (await cookies()).delete(nameOf(tenant, product));
}
