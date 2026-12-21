import 'server-only';
import path from 'node:path';
import { fileConfigSource } from '@portal/config-fs';
import { openWorkspace, resolveScreen, type Screen, type Workspace } from '@portal/engine';
import { currentRole } from './session.ts';

/** Configuration, read fresh on every request. PORTAL_CONFIG_DIR overrides the default <repo>/config. */
export const config = fileConfigSource(
    process.env.PORTAL_CONFIG_DIR ?? path.join(process.cwd(), '..', '..', 'config'),
);

export type Opened =
    | { status: 'ok'; workspace: Workspace; screen: Screen; applied: string[] }
    | { status: 'signed-out' | 'not-found' | 'forbidden' };

/**
 * The one access check used by the page and every endpoint:
 * session → tenant offers product → screen exists and is available → role has its permission.
 */
export async function openScreen(tenant: string, product: string, screenId?: string): Promise<Opened> {
    const role = await currentRole();
    if (!role) return { status: 'signed-out' };
    const workspace = await openWorkspace(config, tenant, product, role);
    if (!workspace) return { status: 'not-found' };
    const resolved = await resolveScreen(config, workspace.scope, screenId ?? workspace.product.home);
    if (!resolved) return { status: 'not-found' };
    if (!workspace.permissions.includes(resolved.screen.permission)) return { status: 'forbidden' };
    return { status: 'ok', workspace, ...resolved };
}
