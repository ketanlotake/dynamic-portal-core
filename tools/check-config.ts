/**
 * pnpm check:config — the definition of "valid". Reads every config file, resolves every screen for
 * every tenant × product × role and checks references. Also enforces governance rules on code.
 * Runs in CI on every pull request.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
    checkComponent,
    componentIds,
    inherit,
    isInput,
    openWorkspace,
    resolveScreen,
    tenantChain,
    walk,
    type Screen,
} from '@portal/engine';
import { repo, source } from './lib.ts';

const problems: string[] = [];
const add = (p: string) => problems.push(p);

async function safely<T>(what: string, run: () => Promise<T>): Promise<T | undefined> {
    try {
        return await run();
    } catch (error) {
        add(`${what}: ${(error as Error).message}`);
        return undefined;
    }
}

const [tenants = [], products = [], roles = [], screenIds = []] = await Promise.all([
    safely('tenants', () => source.tenants()),
    safely('products', () => source.products()),
    safely('roles.json', () => source.roles()),
    safely('screens', () => source.screenIds()),
]);

// ---------------------------------------------------------------- tenants, products, roles
const tenantIds = new Set(tenants.map((t) => t.id));
const productIds = new Set(products.map((p) => p.id));
if (tenantIds.size !== tenants.length) add('tenants: duplicate id');
if (productIds.size !== products.length) add('products: duplicate id');
for (const t of tenants) {
    if (t.parent && !tenantIds.has(t.parent)) add(`tenants/${t.id}: parent "${t.parent}" not found`);
    for (const p of t.products ?? [])
        if (!productIds.has(p)) add(`tenants/${t.id}: product "${p}" not found`);
    if (!t.parent && !t.products?.length) add(`tenants/${t.id}: a main tenant needs products`);
}
for (const p of products)
    if (!screenIds.includes(p.home)) add(`products/${p.id}: home screen "${p.home}" not found`);

// ---------------------------------------------------------------- override file names
const scopes = new Set([
    ...productIds,
    ...tenantIds,
    ...[...tenantIds].flatMap((t) => [...productIds].map((p) => `${t}.${p}`)),
]);
for (const id of screenIds)
    for (const scope of (await safely(id, () => source.overrideScopes(id))) ?? [])
        if (!scopes.has(scope))
            add(
                `screens/${id}/overrides/${scope}.json: "${scope}" is not a product, tenant or tenant.product`,
            );

// ---------------------------------------------------------------- every resolved view
function checkScreen(screen: Screen, where: string) {
    const ids = componentIds(screen.components);
    for (const dup of new Set(ids.filter((x, i) => ids.indexOf(x) !== i)))
        add(`${where}: duplicate component id "${dup}"`);
    const known = new Set(ids);
    const inputIds = new Set(
        walk(screen.components)
            .filter(isInput)
            .map((c) => c.id),
    );
    for (const c of walk(screen.components)) {
        for (const p of checkComponent(c)) add(`${where}: ${p}`);
        for (const e of c.on?.change ?? []) {
            if ('set' in e && !inputIds.has(e.set)) add(`${where}: "${c.id}" sets unknown input "${e.set}"`);
            // `clear` may also name data set by the backend (e.g. a calculated result), so it is not checked.
        }
    }
    const actionIds = screen.actions.map((a) => a.id);
    for (const dup of new Set(actionIds.filter((x, i) => actionIds.indexOf(x) !== i)))
        add(`${where}: duplicate action id "${dup}"`);
    for (const a of screen.actions)
        for (const { to } of a.next)
            if (to !== '@back' && !screenIds.includes(to))
                add(`${where}: action "${a.id}" goes to unknown screen "${to}"`);
    for (const v of screen.validations) {
        if (v.field && !known.has(v.field)) add(`${where}: validation on unknown field "${v.field}"`);
        for (const a of v.actions ?? [])
            if (!actionIds.includes(a)) add(`${where}: validation names unknown action "${a}"`);
    }
}

let views = 0;
for (const tenant of tenants) {
    const chain = await safely(`tenants/${tenant.id}`, async () => tenantChain(tenants, tenant.id));
    if (!chain) continue;
    for (const product of inherit(chain).products) {
        for (const role of roles) {
            const workspace = await openWorkspace(source, tenant.id, product, role.id);
            if (!workspace) continue;
            for (const id of screenIds) {
                const resolved = await safely(`${id} (${tenant.id}/${product})`, () =>
                    resolveScreen(source, workspace.scope, id),
                );
                if (!resolved) continue;
                views++;
                checkScreen(resolved.screen, `${id} (${tenant.id}/${product}/${role.id})`);
            }
        }
    }
}

// ---------------------------------------------------------------- governance on code
// Business names belong in config/, never in code: a tenant or product id in source is a bug.
const codeDirs = ['packages/engine/src', 'packages/ui/src', 'packages/config-fs/src', 'apps/web/src'];
const names = [...tenantIds, ...productIds].filter((n) => n.length > 2);
for (const dir of codeDirs) {
    const files = (await readdir(path.join(repo, dir), { recursive: true })).filter((f) =>
        /\.(ts|tsx)$/.test(f),
    );
    for (const file of files) {
        const text = await readFile(path.join(repo, dir, file), 'utf8');
        for (const name of names)
            if (new RegExp(`['"\`]${name}['"\`.]`).test(text))
                add(`${dir}/${file}: mentions "${name}"; tenant and product names belong in config/`);
    }
}

const unique = [...new Set(problems)];
if (unique.length) {
    console.error(`check:config found ${unique.length} problem(s):\n\n${unique.join('\n\n')}`);
    process.exit(1);
}
console.log(
    `Config OK: ${tenants.length} tenants (${tenants.filter((t) => t.parent).length} sub-tenants), ${products.length} products, ` +
        `${roles.length} roles, ${screenIds.length} screens, ${views} resolved views.`,
);
