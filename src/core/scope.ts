import type { Brand, Tenant } from './schema.ts';

/** Who is asking: the tenant (leaf of its chain), the product and the user's role. */
export type Scope = Readonly<{
    tenant: string;
    product: string;
    role: string;
    /** Root first, e.g. ['beta', 'beta-01']. */
    tenants: readonly string[];
}>;

/** Root-first chain of a tenant: ['beta', 'beta-01'] for sub-tenant beta-01. */
export function tenantChain(tenants: readonly Tenant[], id: string): Tenant[] {
    const byId = new Map(tenants.map((t) => [t.id, t]));
    const chain: Tenant[] = [];
    for (let t = byId.get(id); t; t = t.parent ? byId.get(t.parent) : undefined) {
        if (chain.includes(t)) throw new Error(`Tenant parent loop at "${t.id}"`);
        chain.unshift(t);
    }
    return chain;
}

/** Brand and products inherited down the chain; a sub-tenant overrides only what it sets. */
export function effectiveTenant(chain: readonly Tenant[]): { brand: Brand; products: string[] } {
    let brand: Brand = {};
    let products: string[] = [];
    for (const t of chain) {
        brand = { ...brand, ...t.brand };
        if (t.products) products = t.products;
    }
    return { brand, products };
}

/**
 * Override files that apply, weakest first:
 * common → product → tenant → tenant.product → sub-tenant → sub-tenant.product (any depth).
 * `common` is the screen file itself, so it is not listed.
 */
export function overrideScopes(scope: Scope): string[] {
    const names = [scope.product];
    for (const t of scope.tenants) names.push(t, `${t}.${scope.product}`);
    return names;
}

/** Context values that rules can read next to form data. */
export function ruleContext(scope: Scope): Record<string, unknown> {
    return { $tenant: scope.tenant, $tenants: scope.tenants, $product: scope.product, $role: scope.role };
}
