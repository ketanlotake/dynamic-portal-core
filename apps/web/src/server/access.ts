import 'server-only';
import path from 'node:path';
import { fileConfigSource } from '@portal/config-fs';
import { openWorkspace, resolveScreen, type Screen, type Workspace } from '@portal/engine';
import { currentRole } from './session.ts';

/** Configuration, read fresh on every request. PORTAL_CONFIG_DIR overrides the default <repo>/config. */
export const config = fileConfigSource(
    process.env.PORTAL_CONFIG_DIR ?? path.join(process.cwd(), '..', '..', 'config'),
);

/** Portal name in the top and bottom bands of every page. */
export const portalName = process.env.PORTAL_NAME ?? 'Insurance.';

export type Opened =
    | { status: 'ok'; workspace: Workspace; screen: Screen; applied: string[] }
    | { status: 'signed-out' | 'not-found' | 'forbidden' };

/**
 * The one access check used by the pages and every endpoint:
 * session → tenant offers product → screen exists at this level and is available → role has its permission.
 * Without a product it opens the tenant-level home (product selection).
 */
export async function openScreen(
    tenant: string,
    product: string | undefined,
    screenId?: string,
): Promise<Opened> {
    const role = await currentRole();
    if (!role) return { status: 'signed-out' };
    const workspace = await openWorkspace(config, tenant, product, role);
    if (!workspace) return { status: 'not-found' };
    const id = screenId ?? (workspace.product ? workspace.product.home : workspace.home);
    if (!id) return { status: 'not-found' };
    const resolved = await resolveScreen(config, workspace.scope, id);
    if (!resolved) return { status: 'not-found' };
    if (!workspace.permissions.includes(resolved.screen.permission)) return { status: 'forbidden' };
    return { status: 'ok', workspace, ...resolved };
}
