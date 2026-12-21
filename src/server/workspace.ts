import 'server-only';
import { openWorkspace, resolveScreen, type Workspace } from '@/core/resolve.ts';
import type { Screen } from '@/core/schema.ts';
import { fileSource } from './file-source.ts';
import { currentRole } from './session.ts';

export const source = fileSource;

export type OpenScreen =
    | { status: 'ok'; workspace: Workspace; screen: Screen }
    | { status: 'signed-out' | 'not-found' | 'forbidden' };

/** The one server check used by pages and the action endpoint: workspace, screen, permission. */
export async function openScreen(tenant: string, product: string, screenId: string | undefined): Promise<OpenScreen> {
    const role = await currentRole();
    if (!role) return { status: 'signed-out' };
    const workspace = await openWorkspace(source, tenant, product, role);
    if (!workspace) return { status: 'not-found' };
    const screen = await resolveScreen(source, workspace.scope, screenId ?? workspace.product.home);
    if (!screen) return { status: 'not-found' };
    if (!workspace.permissions.has(screen.permission)) return { status: 'forbidden' };
    return { status: 'ok', workspace, screen };
}
