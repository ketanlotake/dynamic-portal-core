import { applyOverride } from './merge.ts';
import { evaluate } from './rules.ts';
import type { Action, Brand, Product, Screen } from './schema.ts';
import { contextOf, inherit, overrideScopes, tenantChain, type Scope } from './scope.ts';
import type { ConfigSource } from './source.ts';

export type Workspace = Readonly<{
    scope: Scope;
    brand: Brand;
    /** The chosen product; undefined on tenant-level screens. */
    product?: Product;
    /** Tenant-level home screen (e.g. product selection). */
    home?: string;
    permissions: readonly string[];
}>;

/**
 * (tenant, product?, role) → workspace, or undefined when any is unknown or the tenant does not
 * offer the product. Without a product it is a tenant-level workspace (before a product is chosen).
 * The only place tenant/product access is decided.
 */
export async function openWorkspace(
    source: ConfigSource,
    tenantId: string,
    productId: string | undefined,
    roleId: string,
): Promise<Workspace | undefined> {
    const [tenants, products, roles] = await Promise.all([
        source.tenants(),
        source.products(),
        source.roles(),
    ]);
    const chain = tenantChain(tenants, tenantId);
    const role = roles.find((r) => r.id === roleId);
    if (chain.length === 0 || !role) return undefined;
    const { brand, home, products: offered } = inherit(chain);
    let product: Product | undefined;
    if (productId !== undefined) {
        product = products.find((p) => p.id === productId);
        if (!product || !offered.includes(product.id)) return undefined;
    }
    return {
        scope: { tenant: tenantId, product: product?.id, role: roleId, tenants: chain.map((t) => t.id) },
        brand: { name: tenantId, ...brand },
        product,
        home,
        permissions: role.permissions,
    };
}

/** Products a tenant offers, in its configured order (for the product selection screen). */
export async function offeredProducts(source: ConfigSource, tenantId: string): Promise<Product[]> {
    const [tenants, products] = await Promise.all([source.tenants(), source.products()]);
    const ids = inherit(tenantChain(tenants, tenantId)).products;
    return ids.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p);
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
    const [base, existing] = await Promise.all([source.screen(screenId), source.overrideScopes(screenId)]);
    // A screen opens only at its own level: tenant screens without a product, product screens with one.
    if (!base || (base.level === 'tenant') !== !scope.product) return undefined;
    const applied = overrideScopes(scope).filter((s) => existing.includes(s));
    const overrides = await Promise.all(applied.map((s) => source.override(screenId, s)));
    let screen = base;
    overrides.forEach((o, i) => {
        if (o) screen = applyOverride(screen, o, `${screenId}/overrides/${applied[i]}.json`);
    });
    return evaluate(screen.available, contextOf(scope), true) ? { screen, applied } : undefined;
}

export type MenuItem = Readonly<{ id: string; label: string; order: number; group?: string }>;

/** Menu = every available screen with a `menu` entry that the role may open. */
export async function buildMenu(source: ConfigSource, workspace: Workspace): Promise<MenuItem[]> {
    const ids = await source.screenIds();
    const resolved = await Promise.all(ids.map((id) => resolveScreen(source, workspace.scope, id)));
    return resolved
        .map((r) => r?.screen)
        .filter((s): s is Screen => !!s?.menu && workspace.permissions.includes(s.permission))
        .map((s) => ({ id: s.id, label: s.menu!.label, order: s.menu!.order, group: s.menu!.group }))
        .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/** First `next` entry whose `when` matches; undefined = stay on the screen. */
export function decideNext(action: Action, input: Readonly<Record<string, unknown>>): string | undefined {
    return action.next.find((n) => evaluate(n.when, input, true))?.to;
}
