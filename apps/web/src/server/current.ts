import 'server-only';
import { cookies } from 'next/headers';
import { backend, type Instance } from './backend.ts';

/**
 * The work in progress of this browser, one per tenant and product. Its data is in the backend; the
 * browser holds only an http-only cookie that says which instance it is, so no id is in a URL,
 * request body or response.
 */
const PREFIX = 'portal-work.';
const nameOf = (tenant: string, product: string) => `${PREFIX}${tenant}.${product}`;

export async function currentInstance(tenant: string, product: string): Promise<Instance | undefined> {
    const id = (await cookies()).get(nameOf(tenant, product))?.value;
    const found = id ? await backend.getInstance(id) : undefined;
    return found?.tenant === tenant && found.product === product ? found : undefined;
}

export async function setCurrentInstance(tenant: string, product: string, id: string) {
    (await cookies()).set(nameOf(tenant, product), id, { httpOnly: true, sameSite: 'lax', path: '/' });
}

/** The next screen starts empty. The saved data stays in the backend. */
export async function leaveCurrentInstance(tenant: string, product: string) {
    (await cookies()).delete(nameOf(tenant, product));
}

/** At sign-in: a new user never continues the previous user's work. */
export async function leaveAllInstances() {
    const jar = await cookies();
    for (const { name } of jar.getAll()) if (name.startsWith(PREFIX)) jar.delete(name);
}
