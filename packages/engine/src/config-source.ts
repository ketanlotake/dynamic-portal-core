import type { Component, Flow, Override, Screen } from './schema/screen-schema.ts';
import type { MenuEntry, Offering, Product, Tenant } from './schema/tenant-schema.ts';

/**
 * Where configuration comes from. Today: JSON files (packages/config-reader).
 * Tomorrow: a database or config service implementing the same reads; nothing else changes.
 * Implementations read fresh data on every call (no caching, by design). Requests use the
 * single-item reads, so one request reads only the files it needs, each once; the list reads are
 * for the start page (/) and the tools.
 */
export interface ConfigSource {
    tenant(id: string): Promise<Tenant | undefined>;
    tenants(): Promise<Tenant[]>;
    product(id: string): Promise<Product | undefined>;
    products(): Promise<Product[]>;
    /** What one tenant sells (config/offerings/<tenant>.json); undefined = inherits its parent's. */
    offering(tenantId: string): Promise<Offering | undefined>;
    offerings(): Promise<Offering[]>;
    menu(): Promise<MenuEntry[]>;
    screenIds(): Promise<string[]>;
    /** Shared section config/sections/<id>.json, used by screens with `{ "use": id }`. */
    section(id: string): Promise<Component | undefined>;
    sections(): Promise<Component[]>;
    flow(id: string): Promise<Flow | undefined>;
    flows(): Promise<Flow[]>;
    screen(id: string): Promise<Screen | undefined>;
    /** Scopes that have an override for this screen (e.g. ['product', 'tenant', 'tenant.product']). */
    overrideScopes(screenId: string): Promise<string[]>;
    override(screenId: string, scope: string): Promise<Override | undefined>;
}
