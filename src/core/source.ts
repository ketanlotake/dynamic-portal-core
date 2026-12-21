import type { Override, Product, Role, Screen, Tenant } from './schema.ts';

/**
 * Where configuration comes from. Today: JSON files (src/server/file-source.ts). Later: a database
 * or config server implementing the same five reads; nothing else changes.
 */
export interface ConfigSource {
    tenants(): Promise<Tenant[]>;
    products(): Promise<Product[]>;
    roles(): Promise<Role[]>;
    screenIds(): Promise<string[]>;
    screen(id: string): Promise<Screen | undefined>;
    /** Override of one screen for one scope (`life`, `alpha`, `alpha.life`…), if any. */
    override(screenId: string, scope: string): Promise<Override | undefined>;
}
