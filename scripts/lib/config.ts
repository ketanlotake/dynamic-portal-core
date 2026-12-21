/**
 * Shared by every script: loads ./config and ./requirements from disk and checks them.
 * The app reads config through src/server/file-source.ts; scripts use this plain-Node copy
 * because the server one is marked server-only.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { checkComponent } from '../../src/core/catalogue.ts';
import { componentIds } from '../../src/core/merge.ts';
import { openWorkspace, resolveScreen } from '../../src/core/resolve.ts';
import {
    OverrideSchema,
    ProductsFile,
    RolesFile,
    ScreenSchema,
    TenantsFile,
    type Component,
    type Screen,
} from '../../src/core/schema.ts';
import { effectiveTenant, overrideScopes, tenantChain, type Scope } from '../../src/core/scope.ts';
import type { ConfigSource } from '../../src/core/source.ts';

export const repo = process.cwd();
const configRoot = path.join(repo, 'config');
export const problems: string[] = [];

const list = async (dir: string, ext: string) =>
    (await readdir(dir).catch(() => [] as string[])).filter((f) => f.endsWith(ext)).map((f) => f.slice(0, -ext.length)).sort();

async function load<T>(file: string, schema: z.ZodType<T>): Promise<T | undefined> {
    try {
        const parsed = schema.safeParse(JSON.parse(await readFile(path.join(configRoot, file), 'utf8')));
        if (parsed.success) return parsed.data;
        problems.push(`config/${file}\n${z.prettifyError(parsed.error)}`);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') problems.push(`config/${file}: ${String(error)}`);
    }
    return undefined;
}

export const tenants = (await load('tenants.json', TenantsFile)) ?? [];
export const products = (await load('products.json', ProductsFile)) ?? [];
export const roles = (await load('roles.json', RolesFile)) ?? [];
export const screenIds = await list(path.join(configRoot, 'screens'), '.json');
export const overrideFiles: { screen: string; scope: string }[] = [];
for (const screen of (await readdir(path.join(configRoot, 'overrides')).catch(() => [] as string[])).sort())
    for (const scope of await list(path.join(configRoot, 'overrides', screen), '.json')) overrideFiles.push({ screen, scope });

export const source: ConfigSource = {
    tenants: async () => tenants,
    products: async () => products,
    roles: async () => roles,
    screenIds: async () => screenIds,
    screen: (id) => load(`screens/${id}.json`, ScreenSchema),
    override: (id, scope) => load(`overrides/${id}/${scope}.json`, OverrideSchema),
};

/** Builds a scope for scripts; the role does not change resolution. */
export function scopeOf(tenant: string, product: string, role = roles[0]?.id ?? ''): Scope {
    return { tenant, product, role, tenants: tenantChain(tenants, tenant).map((t) => t.id) };
}

/** Override files that exist for this screen and scope, in the order they apply. */
export const appliedOverrides = (screen: string, scope: Scope) =>
    overrideScopes(scope).filter((s) => overrideFiles.some((o) => o.screen === screen && o.scope === s));

/** Every (tenant, product) pair a tenant offers. */
export function workspaces(): { tenant: string; product: string }[] {
    return tenants.flatMap((t) => effectiveTenant(tenantChain(tenants, t.id)).products.map((product) => ({ tenant: t.id, product })));
}

// ---------------------------------------------------------------- requirements

export type Story = { id: string; title: string; status: string; file: string; body: string };

/** Reads requirements/stories/US-xxx.md. Front matter: id, title, status. */
export async function loadStories(): Promise<Story[]> {
    const dir = path.join(repo, 'requirements', 'stories');
    const stories: Story[] = [];
    for (const name of await list(dir, '.md')) {
        const text = (await readFile(path.join(dir, `${name}.md`), 'utf8')).replace(/\r\n/g, '\n');
        const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
        const file = `requirements/stories/${name}.md`;
        if (!match) {
            problems.push(`${file}: missing front matter (--- id / title / status ---)`);
            continue;
        }
        const meta = Object.fromEntries(
            match[1]!.split('\n').map((line) => {
                const i = line.indexOf(':');
                return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
            }),
        );
        if (meta.id !== name) problems.push(`${file}: id must be "${name}"`);
        if (!meta.title) problems.push(`${file}: title is missing`);
        stories.push({ id: meta.id ?? name, title: meta.title ?? '', status: meta.status ?? 'draft', file, body: match[2]! });
    }
    return stories;
}

// ---------------------------------------------------------------- story references

export type StoryRef = { story: string; where: string };

const walk = (nodes: readonly Component[]): Component[] => nodes.flatMap((n) => [n, ...walk(n.children ?? [])]);

/** Every `stories` reference in screen and override files, with where it sits. */
export async function storyRefs(): Promise<StoryRef[]> {
    const refs: StoryRef[] = [];
    const add = (ids: unknown, where: string) => {
        if (Array.isArray(ids)) for (const story of ids) refs.push({ story: String(story), where });
    };
    for (const id of screenIds) {
        const screen = await source.screen(id);
        if (!screen) continue;
        const file = `config/screens/${id}.json`;
        add(screen.stories, file);
        for (const c of walk(screen.components)) add(c.stories, `${file} → ${c.id}`);
        for (const a of screen.actions) add(a.stories, `${file} → action ${a.id}`);
    }
    for (const { screen, scope } of overrideFiles) {
        const o = await source.override(screen, scope);
        if (!o) continue;
        const file = `config/overrides/${screen}/${scope}.json`;
        add(o.stories, file);
        for (const { component } of o.add ?? []) for (const c of walk([component])) add(c.stories, `${file} → ${c.id}`);
        for (const [id, a] of Object.entries(o.actions ?? {})) add(a.stories, `${file} → action ${id}`);
    }
    return refs;
}

// ---------------------------------------------------------------- full check

/** Runs every check; returns the number of resolved views. Problems go to `problems`. */
export async function checkAll(): Promise<number> {
    const tenantIds = new Set(tenants.map((t) => t.id));
    const productIds = new Set(products.map((p) => p.id));
    if (tenantIds.size !== tenants.length) problems.push('tenants.json: duplicate id');
    if (productIds.size !== products.length) problems.push('products.json: duplicate id');
    for (const t of tenants) {
        if (t.parent && !tenantIds.has(t.parent)) problems.push(`tenants.json: "${t.id}" parent "${t.parent}" not found`);
        for (const p of t.products ?? []) if (!productIds.has(p)) problems.push(`tenants.json: "${t.id}" product "${p}" not found`);
    }
    for (const p of products) if (!screenIds.includes(p.home)) problems.push(`products.json: "${p.id}" home "${p.home}" not found`);

    // An override named after an unknown scope would silently never apply.
    const scopes = new Set([...productIds, ...tenantIds, ...[...tenantIds].flatMap((t) => [...productIds].map((p) => `${t}.${p}`))]);
    for (const { screen, scope } of overrideFiles) {
        if (!screenIds.includes(screen)) problems.push(`config/overrides/${screen}: no screen "${screen}"`);
        if (!scopes.has(scope)) problems.push(`config/overrides/${screen}/${scope}.json: "${scope}" is not a product, tenant or tenant.product`);
    }

    // Story references must point at real stories.
    const stories = new Set((await loadStories()).map((s) => s.id));
    for (const ref of await storyRefs()) if (!stories.has(ref.story)) problems.push(`${ref.where}: unknown story "${ref.story}"`);

    let resolved = 0;
    for (const { tenant, product } of workspaces()) {
        for (const role of roles) {
            const workspace = await openWorkspace(source, tenant, product, role.id);
            if (!workspace) continue;
            for (const id of screenIds) {
                let screen: Screen | undefined;
                try {
                    screen = await resolveScreen(source, workspace.scope, id);
                } catch (error) {
                    problems.push(`${id} (${tenant}/${product}): ${(error as Error).message}`);
                    continue;
                }
                if (!screen) continue;
                resolved++;
                const where = `${id} (${tenant}/${product})`;
                const ids = componentIds(screen.components);
                for (const dup of ids.filter((x, i) => ids.indexOf(x) !== i)) problems.push(`${where}: duplicate component id "${dup}"`);
                for (const c of walk(screen.components)) for (const p of checkComponent(c)) problems.push(`${where}: ${p}`);
                for (const action of screen.actions)
                    for (const { to } of action.next)
                        if (to !== '@back' && !screenIds.includes(to)) problems.push(`${where}: action "${action.id}" goes to unknown screen "${to}"`);
            }
        }
    }
    return resolved;
}

export function report(ok: string): void {
    const unique = [...new Set(problems)];
    if (unique.length) {
        console.error(`Found ${unique.length} problem(s):\n\n${unique.join('\n\n')}`);
        process.exit(1);
    }
    console.log(ok);
}
