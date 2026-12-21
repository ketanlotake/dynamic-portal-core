import type { Brand, Tenant } from './schema.ts';

/**
 * Who is asking. `tenants` is the root-first chain, e.g. ['parent', 'parent-01'].
 * `product` is undefined on tenant-level screens (before a product is chosen).
 */
export type Scope = Readonly<{ tenant: string; product?: string; role: string; tenants: readonly string[] }>;

/** Root-first chain of a tenant. Empty when unknown. Fails on a parent loop. */
export function tenantChain(tenants: readonly Tenant[], id: string): Tenant[] {
    const byId = new Map(tenants.map((t) => [t.id, t]));
    const chain: Tenant[] = [];
    for (let t = byId.get(id); t; t = t.parent ? byId.get(t.parent) : undefined) {
        if (chain.includes(t)) throw new Error(`Tenant parent loop at "${t.id}"`);
        chain.unshift(t);
    }
    return chain;
}

/** Brand, home and products inherited down the chain; each level overrides only what it sets. */
export function inherit(chain: readonly Tenant[]): { brand: Brand; home?: string; products: string[] } {
    let brand: Brand = {};
    let home: string | undefined;
    let products: string[] = [];
    for (const t of chain) {
        brand = { ...brand, ...t.brand };
        home = t.home ?? home;
        if (t.products) products = t.products;
    }
    return { brand, home, products };
}

/**
 * Override files that apply, weakest first (the screen file itself is "common"):
 * product → tenant → tenant.product → sub-tenant → sub-tenant.product, for any depth.
 */
export function overrideScopes(scope: Scope): string[] {
    if (!scope.product) return [...scope.tenants];
    const names = [scope.product];
    for (const t of scope.tenants) names.push(t, `${t}.${scope.product}`);
    return names;
}

/** Context values rules and expressions can read next to form data. */
export function contextOf(scope: Scope): Record<string, unknown> {
    return { $tenant: scope.tenant, $tenants: scope.tenants, $product: scope.product, $role: scope.role };
}
