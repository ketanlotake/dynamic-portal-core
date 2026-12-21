import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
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
 *   config/tenants/**\/<tenant>.json        one file per tenant; sub-folders are free
 *   config/products/<product>.json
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

    async function readAll<T extends { id: string }>(dir: string, schema: z.ZodType<T>): Promise<T[]> {
        const files = await jsonFiles(path.join(root, dir));
        const items: (T | undefined)[] = await Promise.all(
            files.map(async (f) => {
                const item = await readJson(f, schema);
                if (item && item.id !== path.basename(f, '.json'))
                    throw new Error(`${path.relative(root, f)}: id must equal the file name`);
                return item;
            }),
        );
        return items.filter((x): x is T => x !== undefined).sort((a, b) => a.id.localeCompare(b.id));
    }

    return {
        tenants: () => readAll('tenants', TenantSchema),
        products: () => readAll('products', ProductSchema),
        roles: async () => (await readJson(path.join(root, 'roles.json'), RolesFileSchema)) ?? [],
        async screenIds() {
            const entries = await readdir(path.join(root, 'screens'), { withFileTypes: true });
            return entries
                .filter((e) => e.isDirectory())
                .map((e) => e.name)
                .sort();
        },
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
