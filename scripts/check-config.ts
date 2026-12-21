/**
 * pnpm check:config — reads every file in ./config, then resolves every screen for every
 * tenant × product × role, so a broken override or a wrong `next` target fails before the app runs.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import { openWorkspace, resolveScreen } from '../src/core/resolve.ts';
import { OverrideSchema, ProductsFile, RolesFile, ScreenSchema, TenantsFile } from '../src/core/schema.ts';
import { effectiveTenant, tenantChain } from '../src/core/scope.ts';
import type { ConfigSource } from '../src/core/source.ts';

const root = path.join(process.cwd(), 'config');
const problems: string[] = [];

async function load<T>(file: string, schema: z.ZodType<T>): Promise<T | undefined> {
    try {
        const parsed = schema.safeParse(JSON.parse(await readFile(path.join(root, file), 'utf8')));
        if (parsed.success) return parsed.data;
        problems.push(`config/${file}\n${z.prettifyError(parsed.error)}`);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') problems.push(`config/${file}: ${String(error)}`);
    }
    return undefined;
}

const tenants = (await load('tenants.json', TenantsFile)) ?? [];
const products = (await load('products.json', ProductsFile)) ?? [];
const roles = (await load('roles.json', RolesFile)) ?? [];
const screenIds = (await readdir(path.join(root, 'screens'))).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));

const source: ConfigSource = {
    tenants: async () => tenants,
    products: async () => products,
    roles: async () => roles,
    screenIds: async () => screenIds,
    screen: (id) => load(`screens/${id}.json`, ScreenSchema),
    override: (id, scope) => load(`overrides/${id}/${scope}.json`, OverrideSchema),
};

// Tenants: unique ids, parents exist, products exist.
const tenantIds = new Set(tenants.map((t) => t.id));
const productIds = new Set(products.map((p) => p.id));
if (tenantIds.size !== tenants.length) problems.push('tenants.json: duplicate id');
for (const t of tenants) {
    if (t.parent && !tenantIds.has(t.parent)) problems.push(`tenants.json: "${t.id}" parent "${t.parent}" not found`);
    for (const p of t.products ?? []) if (!productIds.has(p)) problems.push(`tenants.json: "${t.id}" product "${p}" not found`);
}
for (const p of products) if (!screenIds.includes(p.home)) problems.push(`products.json: "${p.id}" home "${p.home}" not found`);

// Override files must be named after a real scope, or they would silently never apply.
const scopes = new Set([...productIds, ...tenantIds, ...[...tenantIds].flatMap((t) => [...productIds].map((p) => `${t}.${p}`))]);
for (const dir of await readdir(path.join(root, 'overrides')).catch(() => [])) {
    if (!screenIds.includes(dir)) problems.push(`overrides/${dir}: no screen "${dir}"`);
    for (const file of await readdir(path.join(root, 'overrides', dir))) {
        const scope = file.replace(/\.json$/, '');
        if (!scopes.has(scope)) problems.push(`overrides/${dir}/${file}: "${scope}" is not a product, tenant or tenant.product`);
    }
}

// Resolve everything that can be opened and check where actions lead.
let resolved = 0;
for (const tenant of tenants) {
    const { products: offered } = effectiveTenant(tenantChain(tenants, tenant.id));
    for (const product of offered) {
        for (const role of roles) {
            const workspace = await openWorkspace(source, tenant.id, product, role.id);
            if (!workspace) continue;
            for (const id of screenIds) {
                try {
                    const screen = await resolveScreen(source, workspace.scope, id);
                    if (!screen) continue;
                    resolved++;
                    for (const action of screen.actions)
                        for (const { to } of action.next)
                            if (to !== '@back' && !screenIds.includes(to))
                                problems.push(`${id} (${tenant.id}/${product}): action "${action.id}" goes to unknown screen "${to}"`);
                } catch (error) {
                    problems.push(`${id} (${tenant.id}/${product}): ${(error as Error).message}`);
                }
            }
        }
    }
}

const unique = [...new Set(problems)];
if (unique.length) {
    console.error(`Configuration has ${unique.length} problem(s):\n\n${unique.join('\n\n')}`);
    process.exit(1);
}
console.log(`Configuration OK: ${tenants.length} tenants, ${products.length} products, ${screenIds.length} screens, ${resolved} resolved views.`);
