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
    resolveScreen,
    tenantChain,
    walk,
    type Screen,
    ScreenSchema,
    offered,
    menuFor,
} from '@portal/engine';
import { configRoot, repo, source } from './lib.ts';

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

const [tenants = [], products = [], offerings = [], roles = [], menu = [], screenIds = []] =
    await Promise.all([
        safely('tenants', () => source.tenants()),
        safely('products', () => source.products()),
        safely('offerings', () => source.offerings()),
        safely('roles.json', () => source.roles()),
        safely('menu.json', () => source.menu()),
        safely('screens', () => source.screenIds()),
    ]);

// ---------------------------------------------------------------- tenants, products, roles
const tenantIds = new Set(tenants.map((t) => t.id));
const productIds = new Set(products.map((p) => p.id));
if (tenantIds.size !== tenants.length) add('tenants: duplicate id');
if (productIds.size !== products.length) add('products: duplicate id');
for (const t of tenants) {
    if (t.parent && !tenantIds.has(t.parent)) add(`tenants/${t.id}: parent "${t.parent}" not found`);
    // Requests read one tenant by id, so every file must be where source.tenant(id) looks.
    if (!(await safely(`tenants/${t.id}`, () => source.tenant(t.id))))
        add(
            `tenants/${t.id}: put it in tenants/<id>.json, tenants/<id>/<id>.json or its main tenant's folder`,
        );
    if (!t.parent && !offerings.some((o) => o.tenant === t.id))
        add(`tenants/${t.id}: a main tenant needs config/offerings/${t.id}.json`);
}
for (const e of menu) if (!screenIds.includes(e.screen)) add(`menu.json: unknown screen "${e.screen}"`);
// ---------------------------------------------------------------- shared sections and flows
for (const id of await source.sectionIds()) {
    const section = await safely(`sections/${id}.json`, () => source.section(id));
    for (const c of section ? walk([section]) : [])
        if (!c.use) for (const p of checkComponent(c)) add(`sections/${id}.json: ${p}`);
}
// Templates for pnpm new:screen must make valid screens.
for (const file of (await readdir(path.join(configRoot, 'templates')).catch(() => [])).filter((f) =>
    f.endsWith('.json'),
)) {
    const parsed = ScreenSchema.safeParse({
        id: 'template',
        title: 'Template',
        description: 'Template',
        permission: 'home:view',
        ...(JSON.parse(await readFile(path.join(configRoot, 'templates', file), 'utf8')) as object),
    });
    if (!parsed.success) add(`templates/${file}: ${parsed.error.issues.map((i) => i.message).join('; ')}`);
    for (const c of parsed.success ? walk(parsed.data.components) : [])
        for (const p of checkComponent(c)) add(`templates/${file}: ${p}`);
}
const flowIds = await source.flowIds();
for (const id of flowIds) {
    const flow = await safely(`flows/${id}.json`, () => source.flow(id));
    for (const s of flow?.steps.flatMap((step) => step.screens) ?? []) {
        if (!screenIds.includes(s)) add(`flows/${id}.json: unknown screen "${s}"`);
        else if ((await source.screen(s))?.flow !== id)
            add(`flows/${id}.json: screen "${s}" must set "flow": "${id}"`);
    }
}
// ---------------------------------------------------------------- offerings
for (const o of offerings) {
    const where = `offerings/${o.tenant}`;
    if (!tenantIds.has(o.tenant)) add(`${where}: tenant "${o.tenant}" not found`);
    const listed = o.products.map((p) => p.product);
    for (const p of o.products) {
        if (!productIds.has(p.product)) add(`${where}: product "${p.product}" not found`);
        if (p.from && p.until && p.from > p.until) add(`${where}: ${p.product} "from" is after "until"`);
    }
    for (const dup of new Set(listed.filter((p, i) => listed.indexOf(p) !== i)))
        add(`${where}: product "${dup}" listed twice`);
}
// Screen files (unresolved) for level, code and home checks.
const baseScreens = new Map<string, Screen>();
for (const id of screenIds) {
    const screen = await safely(`screens/${id}/screen.json`, () => source.screen(id));
    if (screen) baseScreens.set(id, screen);
    if (screen?.progress) add(`screens/${id}: set "flow" instead of "progress"`);
    if (screen?.flow && !flowIds.includes(screen.flow)) add(`screens/${id}: unknown flow "${screen.flow}"`);
    else if (screen?.flow && !(await source.flow(screen.flow))?.steps.some((s) => s.screens.includes(id)))
        add(`screens/${id}: add "${id}" to a step of config/flows/${screen.flow}.json`);
}
const codes = [...baseScreens.values()].flatMap((s) => (s.code ? [s.code] : []));
for (const dup of new Set(codes.filter((c, i) => codes.indexOf(c) !== i)))
    add(`screens: duplicate code "${dup}"`);
for (const p of products) {
    const home = baseScreens.get(p.home);
    if (!home) add(`products/${p.id}: home screen "${p.home}" not found`);
    else if (home.level !== 'product')
        add(`products/${p.id}: home "${p.home}" must be a product-level screen`);
}
for (const t of tenants) {
    if (!t.home) continue;
    const home = baseScreens.get(t.home);
    if (!home) add(`tenants/${t.id}: home screen "${t.home}" not found`);
    else if (home.level !== 'tenant') add(`tenants/${t.id}: home "${t.home}" must be a tenant-level screen`);
}
for (const [id, s] of baseScreens) {
    if (s.level !== 'tenant') continue;
    // Tenant-level screens run before a product exists: navigation only, no saved work.
    if (s.needsInstance) add(`screens/${id}: a tenant-level screen cannot need an instance`);
    if (s.actions.some((a) => a.kind === 'submit'))
        add(`screens/${id}: a tenant-level screen cannot have submit actions yet`);
}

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
    const topLevel = new Set(screen.components);
    for (const c of walk(screen.components)) {
        for (const p of checkComponent(c)) add(`${where}: ${p}`);
        if (c.area !== undefined && !topLevel.has(c))
            add(`${where}: "${c.id}" area only works on top-level sections`);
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
    if (!inherit(chain).home) add(`tenants/${tenant.id}: no home screen (set "home" on it or its parent)`);
    // Every listed product, whatever its sale dates, so a product that starts selling later is checked too.
    for (const product of [undefined, ...offered(chain, offerings, products).map((p) => p.id)]) {
        for (const role of roles) {
            // Built here rather than by which hides products outside their sale dates.
            const scope = { tenant: tenant.id, product, role: role.id, tenants: chain.map((t) => t.id) };
            const opened = new Map<string, Screen>();
            for (const id of screenIds) {
                const resolved = await safely(`${id} (${tenant.id}/${product})`, () =>
                    resolveScreen(source, scope, id),
                );
                if (!resolved) continue;
                if (role.permissions.includes(resolved.screen.permission)) opened.set(id, resolved.screen);
                views++;
                checkScreen(resolved.screen, `${id} (${tenant.id}/${product ?? '-'}/${role.id})`);
                if (product && walk(resolved.screen.components).some((c) => c.type === 'product-list'))
                    add(`${id}: product-list is only for tenant-level screens`);
            }
            // The menu is built without reading screens, so prove every shown entry opens here.
            if (product)
                for (const item of menuFor(menu, scope, role.permissions))
                    if (!opened.has(item.id))
                        add(
                            `menu.json: "${item.label}" is shown for ${tenant.id}/${product}/${role.id} but screen "${item.id}" does not open there; narrow its "when"`,
                        );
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
