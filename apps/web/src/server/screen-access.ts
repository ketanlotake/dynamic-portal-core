import 'server-only';
import path from 'node:path';
import { createFileConfigSource } from '@portal/config-reader';
import {
    openWorkspace,
    resolveScreen,
    getBusinessDate,
    type ResolvedScreen,
    type Workspace,
} from '@portal/engine';

/** Configuration, read fresh on every request. PORTAL_CONFIG_DIR overrides the default <repo>/config. */
export const configSource = createFileConfigSource(
    process.env.PORTAL_CONFIG_DIR ?? path.join(process.cwd(), '..', '..', 'config'),
);

/** Portal name in the top and bottom banners of every page. */
export const portalName = process.env.PORTAL_NAME ?? 'Insurance.';

/**
 * The one access check used by the pages and every endpoint: the tenant sells the product, and the
 * screen exists at this level and is available. Without a screen it opens the home screen; without
 * a product, the tenant's home (product selection). undefined = answer 404.
 */
export async function openScreen(
    tenant: string,
    product?: string,
    screenId?: string,
): Promise<{ workspace: Workspace; screen: ResolvedScreen } | undefined> {
    const workspace = await openWorkspace(
        configSource,
        tenant,
        product,
        getBusinessDate(process.env.PORTAL_TIME_ZONE || undefined),
    );
    const id = screenId ?? (product ? workspace?.product?.home : workspace?.home);
    if (!workspace || !id) return undefined;
    const resolved = await resolveScreen(configSource, workspace.scope, id);
    return resolved && { workspace, screen: resolved.screen };
}
