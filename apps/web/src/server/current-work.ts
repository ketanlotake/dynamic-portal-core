import 'server-only';
import { cookies } from 'next/headers';
import type { ResolvedScreen } from '@portal/engine';
import { backendClient, type Instance, type Work } from './backend-client.ts';

/**
 * The work in progress of this browser, one per tenant and product. Its data is in the backend; the
 * browser holds only an http-only cookie that says which instance it is, so no id is in a URL,
 * request body or response.
 */
const cookieNameFor = (tenant: string, product: string) => `portal-work.${tenant}.${product}`;

export async function currentInstance(tenant: string, product: string): Promise<Instance | undefined> {
    const id = (await cookies()).get(cookieNameFor(tenant, product))?.value;
    const found = id ? await backendClient.getInstance(id) : undefined;
    return found?.tenant === tenant && found.product === product ? found : undefined;
}

/** Finished work is only for screens that need it; any other screen starts new work. */
export const instanceForScreen = (screen: ResolvedScreen, instance: Instance | undefined) =>
    instance?.finalScreen && !screen.needsInstance ? undefined : instance;

/**
 * Where the user belongs instead when the work may not show this screen; undefined = it may.
 * Finished work shows only its final screen. A screen that needs data opens only once an action has
 * led to it, so its earlier screens were checked. `null` = there is no work: the product's home.
 */
export function findRequiredScreen(
    screen: ResolvedScreen,
    instance: Instance | undefined,
): string | null | undefined {
    if (!instance) return screen.needsInstance ? null : undefined;
    if (instance.finalScreen) return instance.finalScreen === screen.id ? undefined : instance.finalScreen;
    const reached = instance.screen === screen.id || instance.history.includes(screen.id);
    return screen.needsInstance && !reached ? instance.screen : undefined;
}

/** Screens that led to `screen`. After going back to one without the Back button, those after it are dropped. */
export function historyBefore(screen: string, work: Work | undefined): string[] {
    const history = work?.history ?? [];
    const at = work?.screen === screen ? -1 : history.lastIndexOf(screen);
    return at < 0 ? [...history] : history.slice(0, at);
}

export async function setCurrentInstance(tenant: string, product: string, id: string) {
    (await cookies()).set(cookieNameFor(tenant, product), id, { httpOnly: true, sameSite: 'lax', path: '/' });
}

/** The next screen starts empty. The saved data stays in the backend. */
export async function clearCurrentInstance(tenant: string, product: string) {
    (await cookies()).delete(cookieNameFor(tenant, product));
}
