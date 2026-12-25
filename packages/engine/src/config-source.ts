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
    getTenant(id: string): Promise<Tenant | undefined>;
    listTenants(): Promise<Tenant[]>;
    getProduct(id: string): Promise<Product | undefined>;
    listProducts(): Promise<Product[]>;
    /** What one tenant sells (config/offerings/<tenant>.json); undefined = inherits its parent's. */
    getOffering(tenantId: string): Promise<Offering | undefined>;
    listOfferings(): Promise<Offering[]>;
    getMenu(): Promise<MenuEntry[]>;
    listScreenIds(): Promise<string[]>;
    /** Shared section config/sections/<id>.json, used by screens with `{ "use": id }`. */
    getSection(id: string): Promise<Component | undefined>;
    listSections(): Promise<Component[]>;
    getFlow(id: string): Promise<Flow | undefined>;
    listFlows(): Promise<Flow[]>;
    getScreen(id: string): Promise<Screen | undefined>;
    /** Scopes that have an override for this screen (e.g. ['product', 'tenant', 'tenant.product']). */
    listOverrideScopes(screenId: string): Promise<string[]>;
    getOverride(screenId: string, scope: string): Promise<Override | undefined>;
}
