import type { Brand, Offering, Product, Tenant } from './schema.ts';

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

/** Brand and home inherited down the chain; each level overrides only what it sets. */
export function inherit(chain: readonly Tenant[]): { brand: Brand; home?: string } {
    let brand: Brand = {};
    let home: string | undefined;
    for (const t of chain) {
        brand = { ...brand, ...t.brand };
        home = t.home ?? home;
    }
    return { brand, home };
}

/** A product as one tenant sells it: the tenant's name and description win over the product's. */
export type OfferedProduct = Product & { from?: string; until?: string };

/** The offering that applies: the tenant's own file, else the nearest parent's. */
export function offeringFor(chain: readonly Tenant[], offerings: readonly Offering[]): Offering | undefined {
    for (const t of [...chain].reverse()) {
        const own = offerings.find((o) => o.tenant === t.id);
        if (own) return own;
    }
    return undefined;
}

/**
 * Products a tenant sells on `today` (YYYY-MM-DD), in offering order. Pass `today` undefined to
 * ignore sale dates (tools check every listed product).
 */
export function offered(
    chain: readonly Tenant[],
    offerings: readonly Offering[],
    products: readonly Product[],
    today?: string,
): OfferedProduct[] {
    const offering = offeringFor(chain, offerings);
    return (offering?.products ?? []).flatMap((o) => {
        const product = products.find((p) => p.id === o.product);
        if (!product) return [];
        if (today && ((o.from && today < o.from) || (o.until && today > o.until))) return [];
        return [
            {
                ...product,
                name: o.name ?? product.name,
                description: o.description ?? product.description,
                from: o.from,
                until: o.until,
            },
        ];
    });
}

/** Today as YYYY-MM-DD in the server's time zone. */
export const today = (now = new Date()) =>
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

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
