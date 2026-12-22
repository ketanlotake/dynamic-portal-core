import { applyOverride, expandSections, sectionsUsed } from './merge.ts';
import { evaluate } from './rules.ts';
import type { Action, Brand, Component, MenuEntry, Offering, Product, Screen, Tenant } from './schema.ts';
import {
    contextOf,
    inherit,
    offered,
    offeringFor,
    overrideScopes,
    today,
    type OfferedProduct,
    type Scope,
} from './scope.ts';
import type { ConfigSource } from './source.ts';

export type Workspace = Readonly<{
    scope: Scope;
    brand: Brand;
    /** The chosen product; undefined on tenant-level screens. */
    product?: OfferedProduct;
    /** Products the tenant sells today, in offering order (the product selection screen lists them). */
    offered: readonly OfferedProduct[];
    /** Tenant-level home screen (e.g. product selection). */
    home?: string;
    permissions: readonly string[];
}>;

/**
 * (tenant, product?, role) → workspace, or undefined when any is unknown or the tenant does not
 * sell the product today. Without a product it is a tenant-level workspace (before a product is
 * chosen). The only place tenant/product access is decided. Reads only this tenant's chain, its
 * offering files, the products it sells and roles.json, each once.
 */
export async function openWorkspace(
    source: ConfigSource,
    tenantId: string,
    productId: string | undefined,
    roleId: string,
): Promise<Workspace | undefined> {
    const [chain, roles] = await Promise.all([readChain(source, tenantId), source.roles()]);
    const role = roles.find((r) => r.id === roleId);
    if (chain.length === 0 || !role) return undefined;
    const offerings = (await Promise.all(chain.map((t) => source.offering(t.id)))).filter(
        (o): o is Offering => !!o,
    );
    const ids = offeringFor(chain, offerings)?.products.map((p) => p.product) ?? [];
    const products = (await Promise.all(ids.map((id) => source.product(id)))).filter(
        (p): p is Product => !!p,
    );
    const selling = offered(chain, offerings, products, today());
    const product = productId === undefined ? undefined : selling.find((p) => p.id === productId);
    if (productId !== undefined && !product) return undefined;
    const { brand, home } = inherit(chain);
    return {
        scope: { tenant: tenantId, product: product?.id, role: roleId, tenants: chain.map((t) => t.id) },
        brand: { name: tenantId, ...brand },
        product,
        offered: selling,
        home,
        permissions: role.permissions,
    };
}

/** Root-first tenant chain, reading one tenant file per level. Empty when unknown. */
export async function readChain(source: ConfigSource, tenantId: string): Promise<Tenant[]> {
    const chain: Tenant[] = [];
    for (let id: string | undefined = tenantId; id;) {
        const tenant = await source.tenant(id);
        if (!tenant) return [];
        if (chain.some((t) => t.id === tenant.id)) throw new Error(`Tenant parent loop at "${tenant.id}"`);
        chain.unshift(tenant);
        id = tenant.parent;
    }
    return chain;
}

export type Resolved = { screen: Screen; applied: string[] };

/**
 * The screen as this scope sees it: the common file plus every override that exists for the
 * scope, weakest first. Reads only this screen's files. undefined = missing or not available.
 */
export async function resolveScreen(
    source: ConfigSource,
    scope: Scope,
    screenId: string,
): Promise<Resolved | undefined> {
    const [file, existing] = await Promise.all([source.screen(screenId), source.overrideScopes(screenId)]);
    // A screen opens only at its own level: tenant screens without a product, product screens with one.
    if (!file || (file.level === 'tenant') !== !scope.product) return undefined;
    const applied = overrideScopes(scope).filter((s) => existing.includes(s));
    const [overrides, sections, flow] = await Promise.all([
        Promise.all(applied.map((s) => source.override(screenId, s))),
        readSections(source, file.components),
        file.flow ? source.flow(file.flow) : undefined,
    ]);
    if (file.flow && !flow) throw new Error(`${screenId}: flow "${file.flow}" not found (config/flows/)`);
    const current = flow ? flow.steps.findIndex((s) => s.screens.includes(screenId)) + 1 : 0;
    let screen: Screen = {
        ...file,
        components: expandSections(file.components, sections),
        progress: flow && current ? { steps: flow.steps.map((s) => s.label), current } : file.progress,
    };
    overrides.forEach((o, i) => {
        if (o) screen = applyOverride(screen, o, `${screenId}/overrides/${applied[i]}.json`);
    });
    return evaluate(screen.available, contextOf(scope), true) ? { screen, applied } : undefined;
}

/** The shared sections a screen uses, each read once, following sections that use others. */
async function readSections(source: ConfigSource, components: readonly Component[]) {
    const found = new Map<string, Component>();
    for (let ids = sectionsUsed(components); ids.length;) {
        const read = await Promise.all(ids.map((id) => source.section(id)));
        read.forEach((s, i) => s && found.set(ids[i]!, s));
        ids = sectionsUsed(read.flatMap((s) => (s ? [s] : []))).filter(
            (id) => !found.has(id) && !ids.includes(id),
        );
    }
    return found;
}

export type MenuItem = Readonly<{ id: string; label: string; order: number; group?: string; fresh: boolean }>;

/**
 * Menu = the entries of config/menu.json whose `when` matches this workspace. One file read; no
 * screen is resolved (check:config proves each shown entry opens for that scope and role).
 */
export async function buildMenu(source: ConfigSource, workspace: Workspace): Promise<MenuItem[]> {
    const entries = await source.menu();
    return menuFor(entries, workspace.scope, workspace.permissions);
}

/** Pure part of buildMenu, shared with check:config. */
export function menuFor(
    entries: readonly MenuEntry[],
    scope: Scope,
    permissions: readonly string[],
): MenuItem[] {
    const context = { ...contextOf(scope), $permissions: permissions };
    return entries
        .filter((e) => evaluate(e.when, context, true))
        .map((e) => ({ id: e.screen, label: e.label, order: e.order, group: e.group, fresh: e.fresh }))
        .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/** First `next` entry whose `when` matches; undefined = stay on the screen. */
export function decideNext(action: Action, input: Readonly<Record<string, unknown>>): string | undefined {
    return action.next.find((n) => evaluate(n.when, input, true))?.to;
}
