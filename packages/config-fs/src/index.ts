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
    RolesFileSchema,
    ScreenSchema,
    TenantSchema,
    type ConfigSource,
} from '@portal/engine';

/**
 * ConfigSource over a config folder, used by the portal server and the tools. Reads fresh on every
 * call (no caching, by design) and only the files a request needs, in parallel. Every file is checked by its schema and an invalid
 * file fails with its path.
 *
 *   config/roles.json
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

    /** Names of the `*.json` files directly in a folder. */
    async function names(dir: string): Promise<string[]> {
        const files = await readdir(path.join(root, dir)).catch(() => [] as string[]);
        return files
            .filter((f) => f.endsWith('.json'))
            .map((f) => f.slice(0, -'.json'.length))
            .sort();
    }

    /** All `*.json` files under a folder, any depth. */
    async function jsonFiles(dir: string): Promise<string[]> {
        const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
        return entries
            .filter((e) => e.isFile() && e.name.endsWith('.json'))
            .map((e) => path.join(e.parentPath, e.name));
    }

    /** Every file of a folder; `key` (id or tenant) must equal the file name. */
    async function readAll<T, K extends keyof T & string>(
        dir: string,
        schema: z.ZodType<T>,
        key: K,
    ): Promise<T[]> {
        const files = await jsonFiles(path.join(root, dir));
        const items: (T | undefined)[] = await Promise.all(
            files.map(async (f) => {
                const item = await readJson(f, schema);
                if (item && item[key] !== path.basename(f, '.json'))
                    throw new Error(`${path.relative(root, f)}: ${key} must equal the file name`);
                return item;
            }),
        );
        return items
            .filter((x): x is T => x !== undefined)
            .sort((a, b) => String(a[key]).localeCompare(String(b[key])));
    }

    return {
        async tenant(id) {
            if (!safe(id)) return undefined;
            const dir = path.join(root, 'tenants');
            // tenants/<id>.json, tenants/<id>/<id>.json, else tenants/<folder>/<id>.json.
            const folders = readdir(dir, { withFileTypes: true }).then((es) =>
                es.filter((e) => e.isDirectory()).map((e) => e.name),
            );
            const own = await Promise.all([
                readJson(path.join(dir, `${id}.json`), TenantSchema),
                readJson(path.join(dir, id, `${id}.json`), TenantSchema),
            ]);
            const found =
                own.find((t) => t !== undefined) ??
                (
                    await Promise.all(
                        (await folders).map((f) => readJson(path.join(dir, f, `${id}.json`), TenantSchema)),
                    )
                ).find((t) => t !== undefined);
            if (found && found.id !== id)
                throw new Error(`tenants/**/${id}.json: id must equal the file name`);
            return found;
        },
        tenants: () => readAll('tenants', TenantSchema, 'id'),
        async product(id) {
            if (!safe(id)) return undefined;
            const product = await readJson(path.join(root, 'products', `${id}.json`), ProductSchema);
            if (product && product.id !== id)
                throw new Error(`products/${id}.json: id must equal the file name`);
            return product;
        },
        products: () => readAll('products', ProductSchema, 'id'),
        async offering(tenantId) {
            if (!safe(tenantId)) return undefined;
            const offering = await readJson(path.join(root, 'offerings', `${tenantId}.json`), OfferingSchema);
            if (offering && offering.tenant !== tenantId)
                throw new Error(`offerings/${tenantId}.json: tenant must equal the file name`);
            return offering;
        },
        offerings: () => readAll('offerings', OfferingSchema, 'tenant'),
        roles: async () => (await readJson(path.join(root, 'roles.json'), RolesFileSchema)) ?? [],
        menu: async () => (await readJson(path.join(root, 'menu.json'), MenuFileSchema)) ?? [],
        async screenIds() {
            const entries = await readdir(path.join(root, 'screens'), { withFileTypes: true });
            return entries
                .filter((e) => e.isDirectory())
                .map((e) => e.name)
                .sort();
        },
        async section(id) {
            if (!safe(id)) return undefined;
            const section = await readJson(path.join(root, 'sections', `${id}.json`), ComponentSchema);
            if (section && section.id !== id) throw new Error(`sections/${id}.json: id must be "${id}"`);
            return section;
        },
        sectionIds: () => names('sections'),
        async flow(id) {
            if (!safe(id)) return undefined;
            const flow = await readJson(path.join(root, 'flows', `${id}.json`), FlowSchema);
            if (flow && flow.id !== id) throw new Error(`flows/${id}.json: id must be "${id}"`);
            return flow;
        },
        flowIds: () => names('flows'),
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
