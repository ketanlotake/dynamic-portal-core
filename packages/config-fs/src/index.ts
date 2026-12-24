import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
    ComponentSchema,
    FlowSchema,
    MenuFileSchema,
    OfferingSchema,
    OverrideSchema,
    ProductSchema,
    ScreenSchema,
    TenantSchema,
    type ConfigSource,
} from '@portal/engine';

/**
 * ConfigSource over a config folder, used by the portal server and the tools. Reads fresh on every
 * call (no caching, by design) and only the files a request needs, in parallel. Every file is checked by its schema and an invalid
 * file fails with its path.
 *
 *   config/menu.json
 *   config/tenants/<tenant>.json             main tenant (or config/tenants/<tenant>/<tenant>.json)
 *   config/tenants/<folder>/<sub-tenant>.json  sub-tenants, in their main tenant's folder
 *   config/products/<product>.json
 *   config/offerings/<tenant>.json        products a tenant sells (sub-tenants inherit)
 *   config/sections/<section>.json         shared sections, used by screens with { "use": "<section>" }
 *   config/flows/<flow>.json               steps of a flow, for the progress bar
 *   config/screens/<screen>/screen.json
 *   config/screens/<screen>/overrides/<scope>.json
 */
const safe = (name: string) => /^[a-z0-9][a-z0-9.-]*$/.test(name);

export function fileConfigSource(root: string): ConfigSource {
    async function readJson<T>(file: string, schema: z.ZodType<T>): Promise<T | undefined> {
        let text: string;
        try {
            text = await readFile(file, 'utf8');
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
            throw error;
        }
        const parsed = schema.safeParse(JSON.parse(text));
        if (!parsed.success)
            throw new Error(`${path.relative(root, file)}: ${z.prettifyError(parsed.error)}`);
        return parsed.data;
    }

    /** All `*.json` files under a folder, any depth. */
    async function jsonFiles(dir: string): Promise<string[]> {
        const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
        return entries
            .filter((e) => e.isFile() && e.name.endsWith('.json'))
            .map((e) => path.join(e.parentPath, e.name));
    }

    /** One file whose `key` (id or tenant) must equal its name. */
    async function readNamed<T>(file: string, schema: z.ZodType<T>, key: keyof T): Promise<T | undefined> {
        const item = await readJson(file, schema);
        if (item && item[key] !== path.basename(file, '.json'))
            throw new Error(`${path.relative(root, file)}: ${String(key)} must equal the file name`);
        return item;
    }

    async function readOne<T>(dir: string, id: string, schema: z.ZodType<T>, key: keyof T) {
        return safe(id) ? readNamed(path.join(root, dir, `${id}.json`), schema, key) : undefined;
    }

    /** Every file of a folder, sorted by `key`. */
    async function readAll<T>(dir: string, schema: z.ZodType<T>, key: keyof T): Promise<T[]> {
        const files = await jsonFiles(path.join(root, dir));
        const items: (T | undefined)[] = await Promise.all(files.map((f) => readNamed(f, schema, key)));
        return items
            .filter((x): x is T => x !== undefined)
            .sort((a, b) => String(a[key]).localeCompare(String(b[key])));
    }

    return {
        async tenant(id) {
            // Sub-tenants are in a folder, so find the file by name.
            const files = await jsonFiles(path.join(root, 'tenants'));
            const file = files.find((f) => path.basename(f) === `${id}.json`);
            return file ? readNamed(file, TenantSchema, 'id') : undefined;
        },
        tenants: () => readAll('tenants', TenantSchema, 'id'),
        product: (id) => readOne('products', id, ProductSchema, 'id'),
        products: () => readAll('products', ProductSchema, 'id'),
        offering: (tenantId) => readOne('offerings', tenantId, OfferingSchema, 'tenant'),
        offerings: () => readAll('offerings', OfferingSchema, 'tenant'),
        menu: async () => (await readJson(path.join(root, 'menu.json'), MenuFileSchema)) ?? [],
        async screenIds() {
            const entries = await readdir(path.join(root, 'screens'), { withFileTypes: true });
            return entries
                .filter((e) => e.isDirectory())
                .map((e) => e.name)
                .sort();
        },
        section: (id) => readOne('sections', id, ComponentSchema, 'id'),
        flow: (id) => readOne('flows', id, FlowSchema, 'id'),
        async screen(id) {
            if (!safe(id)) return undefined;
            const screen = await readJson(path.join(root, 'screens', id, 'screen.json'), ScreenSchema);
            if (screen && screen.id !== id) throw new Error(`screens/${id}/screen.json: id must be "${id}"`);
            return screen;
        },
        async overrideScopes(screenId) {
            if (!safe(screenId)) return [];
            const files = await readdir(path.join(root, 'screens', screenId, 'overrides')).catch(
                () => [] as string[],
            );
            return files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length));
        },
        async override(screenId, scope) {
            if (!safe(screenId) || !safe(scope)) return undefined;
            return readJson(
                path.join(root, 'screens', screenId, 'overrides', `${scope}.json`),
                OverrideSchema,
            );
        },
    };
}
