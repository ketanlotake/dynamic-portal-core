import type { Dirent } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { z } from 'zod';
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
 * One mistake in a file, naming the component or action it is in instead of its position:
 * `component "firstName", "width" is "hlf": Invalid option: expected one of …`.
 */
function describeIssue(issue: z.core.$ZodIssue, json: unknown): string {
    let value = json;
    let owner = '';
    let property = '';
    let list = '';
    for (const key of issue.path) {
        value = (value as Record<PropertyKey, unknown> | undefined)?.[key];
        const { id, use } = (value ?? {}) as { id?: unknown; use?: unknown };
        const name = list === 'patch' || (list === 'actions' && typeof key === 'string') ? key : (id ?? use);
        if (typeof name === 'string' && typeof value === 'object') {
            owner = `${list === 'actions' ? 'action' : 'component'} "${name}"`;
            property = '';
        } else property += typeof key === 'number' ? `[${key}]` : `${property && '.'}${String(key)}`;
        if (typeof key === 'string') list = key;
    }
    const text =
        issue.code === 'unrecognized_keys' && issue.message.startsWith('Unrecognized')
            ? `unknown property "${issue.keys.join('", "')}"`
            : issue.message;
    const shown = value === undefined || issue.code === 'unrecognized_keys' ? '' : JSON.stringify(value);
    const at = [owner, property && `"${property}"${shown && ` is ${shown.slice(0, 80)}`}`];
    return [at.filter(Boolean).join(', '), text].filter(Boolean).join(': ');
}

/**
 * ConfigSource over a config folder, used by the portal server and the tools. Reads fresh on every
 * call (no caching, by design) and only the files a request needs, in parallel. Every file is checked
 * by its schema. A file that is invalid or cannot be read fails with its path.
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
const isSafeFileName = (name: string) => /^[a-z0-9][a-z0-9.-]*$/.test(name);

export function createFileConfigSource(root: string): ConfigSource {
    /** A file as errors name it: from the config folder, with `/` on every system. */
    const displayPath = (file: string) => path.relative(root, file).replaceAll('\\', '/');

    async function readJson<T>(file: string, schema: z.ZodType<T>): Promise<T | undefined> {
        let text: string;
        try {
            text = await readFile(file, 'utf8');
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
            throw error;
        }
        let json: unknown;
        try {
            json = JSON.parse(text);
        } catch (error) {
            throw new Error(`${displayPath(file)}: ${(error as Error).message}`);
        }
        const parsed = schema.safeParse(json);
        if (!parsed.success)
            throw new Error(
                `${displayPath(file)}: ${parsed.error.issues.map((i) => describeIssue(i, json)).join('\n')}`,
            );
        return parsed.data;
    }

    /** What a folder that may be missing holds. Any other failure is an error: never go on without the files. */
    async function listEntries(dir: string, recursive = false): Promise<Dirent[]> {
        try {
            return await readdir(dir, { recursive, withFileTypes: true });
        } catch (error) {
            if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
            throw error;
        }
    }

    /** All `*.json` files under a folder, any depth. */
    async function listJsonFiles(dir: string): Promise<string[]> {
        const entries = await listEntries(dir, true);
        return entries
            .filter((e) => e.isFile() && e.name.endsWith('.json'))
            .map((e) => path.join(e.parentPath, e.name));
    }

    /** One file whose `key` (id or tenant) must equal its name. */
    async function readFileWithKey<T>(
        file: string,
        schema: z.ZodType<T>,
        key: keyof T,
    ): Promise<T | undefined> {
        const item = await readJson(file, schema);
        if (item && item[key] !== path.basename(file, '.json'))
            throw new Error(`${displayPath(file)}: ${String(key)} must equal the file name`);
        return item;
    }

    async function readById<T>(dir: string, id: string, schema: z.ZodType<T>, key: keyof T) {
        return isSafeFileName(id)
            ? readFileWithKey(path.join(root, dir, `${id}.json`), schema, key)
            : undefined;
    }

    /** Every file of a folder, sorted by `key`. */
    async function readAll<T>(dir: string, schema: z.ZodType<T>, key: keyof T): Promise<T[]> {
        const files = await listJsonFiles(path.join(root, dir));
        const read = await Promise.allSettled(files.map((f) => readFileWithKey(f, schema, key)));
        const errors = read.flatMap((r) => (r.status === 'rejected' ? [r.reason as Error] : []));
        if (errors.length) throw new AggregateError(errors, errors.map((e) => e.message).join('\n'));
        const items: (T | undefined)[] = read.map((r) => (r.status === 'fulfilled' ? r.value : undefined));
        return items
            .filter((x): x is T => x !== undefined)
            .sort((a, b) => String(a[key]).localeCompare(String(b[key])));
    }

    return {
        async getTenant(id) {
            // A main tenant is found by its name. A sub-tenant is in the folder of its main tenant, so only
            // the folders are listed (one per main tenant), never the sub-tenants.
            const main = await Promise.all([
                readById('tenants', id, TenantSchema, 'id'),
                readById(path.join('tenants', id), id, TenantSchema, 'id'),
            ]);
            if (!isSafeFileName(id) || main[0] || main[1]) return main[0] ?? main[1];
            const entries = await readdir(path.join(root, 'tenants'), { withFileTypes: true });
            const folders = entries.filter((e) => e.isDirectory()).map((e) => path.join('tenants', e.name));
            const found = await Promise.all(folders.map((f) => readById(f, id, TenantSchema, 'id')));
            return found.find((t) => !!t);
        },
        listTenants: () => readAll('tenants', TenantSchema, 'id'),
        getProduct: (id) => readById('products', id, ProductSchema, 'id'),
        listProducts: () => readAll('products', ProductSchema, 'id'),
        getOffering: (tenantId) => readById('offerings', tenantId, OfferingSchema, 'tenant'),
        listOfferings: () => readAll('offerings', OfferingSchema, 'tenant'),
        async getMenu() {
            const menu = await readJson(path.join(root, 'menu.json'), MenuFileSchema);
            if (!menu) throw new Error('menu.json not found (for no menu, write [])');
            return menu;
        },
        async listScreenIds() {
            const entries = await readdir(path.join(root, 'screens'), { withFileTypes: true });
            return entries
                .filter((e) => e.isDirectory())
                .map((e) => e.name)
                .sort();
        },
        getSection: (id) => readById('sections', id, ComponentSchema, 'id'),
        listSections: () => readAll('sections', ComponentSchema, 'id'),
        getFlow: (id) => readById('flows', id, FlowSchema, 'id'),
        listFlows: () => readAll('flows', FlowSchema, 'id'),
        async getScreen(id) {
            if (!isSafeFileName(id)) return undefined;
            const screen = await readJson(path.join(root, 'screens', id, 'screen.json'), ScreenSchema);
            if (screen && screen.id !== id) throw new Error(`screens/${id}/screen.json: id must be "${id}"`);
            return screen;
        },
        async listOverrideScopes(screenId) {
            if (!isSafeFileName(screenId)) return [];
            const entries = await listEntries(path.join(root, 'screens', screenId, 'overrides'));
            return entries
                .filter((e) => e.name.endsWith('.json'))
                .map((e) => e.name.slice(0, -'.json'.length));
        },
        async getOverride(screenId, scope) {
            if (!isSafeFileName(screenId) || !isSafeFileName(scope)) return undefined;
            return readJson(
                path.join(root, 'screens', screenId, 'overrides', `${scope}.json`),
                OverrideSchema,
            );
        },
    };
}
