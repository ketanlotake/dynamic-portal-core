import type { Values } from './rule-evaluator.ts';
import type { Brand, Offering, Product, Tenant } from './schema/tenant-schema.ts';

/**
 * Where the user is. `tenants` is the root-first chain, e.g. ['parent', 'parent-01'].
 * `product` is undefined on tenant-level screens (before a product is chosen).
 */
export type Scope = Readonly<{
    tenant: string;
    product?: string;
    tenants: readonly string[];
    /** The business date of this request (see `getBusinessDate`). */
    today: string;
}>;

/** Brand and home inherited down the chain; each level overrides only what it sets. */
export function inheritTenantSettings(chain: readonly Tenant[]): { brand: Brand; home?: string } {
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
export function findOffering(chain: readonly Tenant[], offerings: readonly Offering[]): Offering | undefined {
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
export function listOfferedProducts(
    chain: readonly Tenant[],
    offerings: readonly Offering[],
    products: readonly Product[],
    today?: string,
): OfferedProduct[] {
    const offering = findOffering(chain, offerings);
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

/**
 * The business date as YYYY-MM-DD: the same on every machine, whatever its own time zone. The server
 * decides it (PORTAL_TIME_ZONE, also used by the backend); the browser receives it as `$today`.
 */
export const getBusinessDate = (timeZone = 'Asia/Tokyo', now = new Date()) =>
    // Swedish dates are written YYYY-MM-DD.
    new Intl.DateTimeFormat('sv-SE', { timeZone }).format(now);

/**
 * Override files that apply, weakest first (the screen file itself is "common"):
 * product → tenant → tenant.product → sub-tenant → sub-tenant.product, for any depth.
 */
export function listOverrideScopes(scope: Scope): string[] {
    if (!scope.product) return [...scope.tenants];
    const names = [scope.product];
    for (const t of scope.tenants) names.push(t, `${t}.${scope.product}`);
    return names;
}

/** Context values rules and expressions can read next to form data. */
export function buildRuleContext(scope: Scope): Values {
    return {
        $tenant: scope.tenant,
        $tenants: scope.tenants,
        $product: scope.product,
        $today: scope.today,
    };
}
