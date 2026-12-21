import 'server-only';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
    OverrideSchema,
    ProductsFile,
    RolesFile,
    ScreenSchema,
    TenantsFile,
} from '@/core/schema.ts';
import type { ConfigSource } from '@/core/source.ts';

/**
 * Reads ./config. Layout:
 *   config/tenants.json, products.json, roles.json
 *   config/screens/<screen>.json
 *   config/overrides/<screen>/<scope>.json   (scope = file name)
 * Every file is checked by its schema; an invalid file fails with its path.
 * Uses path.join only for reading, so Windows and Linux behave the same.
 */
const root = path.join(process.cwd(), 'config');
const cache = new Map<string, Promise<unknown>>();
const useCache = process.env.NODE_ENV === 'production';

async function readJson<T>(file: string, schema: z.ZodType<T>, optional = false): Promise<T | undefined> {
    const key = file;
    if (useCache && cache.has(key)) return cache.get(key) as Promise<T | undefined>;
    const load = (async () => {
        let text: string;
        try {
            text = await readFile(path.join(root, file), 'utf8');
        } catch (error) {
            if (optional && (error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
            throw error;
        }
        const parsed = schema.safeParse(JSON.parse(text));
        if (!parsed.success) throw new Error(`config/${file}: ${z.prettifyError(parsed.error)}`);
        return parsed.data;
    })();
    if (useCache) cache.set(key, load);
    return load;
}

const safe = (name: string) => /^[a-z0-9][a-z0-9.-]*$/.test(name);

export const fileSource: ConfigSource = {
    tenants: async () => (await readJson('tenants.json', TenantsFile))!,
    products: async () => (await readJson('products.json', ProductsFile))!,
    roles: async () => (await readJson('roles.json', RolesFile))!,
    async screenIds() {
        const files = await readdir(path.join(root, 'screens'));
        return files.filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -'.json'.length)).sort();
    },
    async screen(id) {
        if (!safe(id)) return undefined;
        const screen = await readJson(`screens/${id}.json`, ScreenSchema, true);
        if (screen && screen.id !== id) throw new Error(`config/screens/${id}.json: id must be "${id}"`);
        return screen;
    },
    async override(screenId, scope) {
        if (!safe(screenId) || !safe(scope)) return undefined;
        return readJson(`overrides/${screenId}/${scope}.json`, OverrideSchema, true);
    },
};
