import { applyOverride } from './merge.ts';
import { evaluate } from './rules.ts';
import type { Brand, Product, Screen } from './schema.ts';
import { effectiveTenant, overrideScopes, ruleContext, tenantChain, type Scope } from './scope.ts';
import type { ConfigSource } from './source.ts';

export type Workspace = Readonly<{
    scope: Scope;
    brand: Brand;
    product: Product;
    /** Products this tenant can use, for the product switcher. */
    products: Product[];
    permissions: ReadonlySet<string>;
}>;

/**
 * Turns (tenant, product, role) into a workspace, or undefined when any of them is unknown or the
 * tenant does not offer the product. This is the only place multi-tenant / multi-product access is decided.
 */
export async function openWorkspace(
    source: ConfigSource,
    tenantId: string,
    productId: string,
    roleId: string,
): Promise<Workspace | undefined> {
    const [tenants, products, roles] = await Promise.all([source.tenants(), source.products(), source.roles()]);
    const chain = tenantChain(tenants, tenantId);
    if (chain.length === 0) return undefined;
    const { brand, products: offered } = effectiveTenant(chain);
    const product = products.find((p) => p.id === productId);
    const role = roles.find((r) => r.id === roleId);
    if (!product || !offered.includes(product.id) || !role) return undefined;
    return {
        scope: { tenant: tenantId, product: productId, role: roleId, tenants: chain.map((t) => t.id) },
        brand,
        product,
        products: products.filter((p) => offered.includes(p.id)),
        permissions: new Set(role.permissions),
    };
}

/**
 * The screen as this scope sees it: the common file, then every override that exists, weakest
 * first. Returns undefined when the screen does not exist or its `available` rule is false here.
 */
export async function resolveScreen(source: ConfigSource, scope: Scope, screenId: string): Promise<Screen | undefined> {
    let screen = await source.screen(screenId);
    if (!screen) return undefined;
    for (const name of overrideScopes(scope)) {
        const override = await source.override(screenId, name);
        if (override) screen = applyOverride(screen, override, `${screenId}/${name}`);
    }
    return evaluate(screen.available, ruleContext(scope), true) ? screen : undefined;
}

export type MenuItem = Readonly<{ id: string; label: string; order: number }>;

/** Menu = every available screen with a `menu` entry that the role may open. */
export async function buildMenu(source: ConfigSource, workspace: Workspace): Promise<MenuItem[]> {
    const ids = await source.screenIds();
    const screens = await Promise.all(ids.map((id) => resolveScreen(source, workspace.scope, id)));
    return screens
        .filter((s): s is Screen => !!s?.menu && workspace.permissions.has(s.permission))
        .map((s) => ({ id: s.id, label: s.menu!.label, order: s.menu!.order }))
        .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/** First `next` entry whose `when` matches. undefined = stay on the screen. */
export function decideNext(
    next: Screen['actions'][number]['next'],
    input: Readonly<Record<string, unknown>>,
): string | undefined {
    return next.find((n) => evaluate(n.when, input, true))?.to;
}
