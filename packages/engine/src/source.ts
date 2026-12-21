import type { Override, Product, Role, Screen, Tenant } from './schema.ts';

/**
 * Where configuration comes from. Today: JSON files (apps/web/src/server/config-files.ts).
 * Tomorrow: a database or config service implementing the same reads; nothing else changes.
 * Implementations must read fresh data on every call (no caching, by design).
 */
export interface ConfigSource {
    tenants(): Promise<Tenant[]>;
    products(): Promise<Product[]>;
    roles(): Promise<Role[]>;
    screenIds(): Promise<string[]>;
    screen(id: string): Promise<Screen | undefined>;
    /** Scopes that have an override for this screen (e.g. ['product', 'tenant', 'tenant.product']). */
    overrideScopes(screenId: string): Promise<string[]>;
    override(screenId: string, scope: string): Promise<Override | undefined>;
}
