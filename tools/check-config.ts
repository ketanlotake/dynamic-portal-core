/**
 * pnpm check:config — the definition of "valid". Reads every config file, resolves every screen for
 * every tenant × product and checks references. Also enforces governance rules on code.
 * Runs in CI on every pull request.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
    checkComponent,
    inherit,
    inputsInOrder,
    isInput,
    resolveScreen,
    readChain,
    walk,
    type ResolvedScreen,
    type Screen,
    offered,
    menuFor,
    today,
    toType,
    type InputType,
} from '@portal/engine';
import { repo, source } from './lib.ts';

const problems: string[] = [];
const add = (p: string) => problems.push(p);

const duplicates = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);

async function safely<T>(what: string, run: () => Promise<T>): Promise<T | undefined> {
    try {
        return await run();
    } catch (error) {
        add(`${what}: ${(error as Error).message}`);
        return undefined;
    }
}

const [tenants = [], products = [], offerings = [], menu = [], screenIds = []] = await Promise.all([
    safely('tenants', () => source.tenants()),
    safely('products', () => source.products()),
    safely('offerings', () => source.offerings()),
    safely('menu.json', () => source.menu()),
    safely('screens', () => source.screenIds()),
]);

// ---------------------------------------------------------------- tenants, products
const tenantIds = new Set(tenants.map((t) => t.id));
const productIds = new Set(products.map((p) => p.id));
if (tenantIds.size !== tenants.length) add('tenants: duplicate id');
if (productIds.size !== products.length) add('products: duplicate id');
for (const t of tenants) {
    if (t.parent && !tenantIds.has(t.parent)) add(`tenants/${t.id}: parent "${t.parent}" not found`);
    if (!t.parent && !offerings.some((o) => o.tenant === t.id))
        add(`tenants/${t.id}: a main tenant needs config/offerings/${t.id}.json`);
}
for (const e of menu) if (!screenIds.includes(e.screen)) add(`menu.json: unknown screen "${e.screen}"`);
// ---------------------------------------------------------------- offerings
for (const o of offerings) {
    const where = `offerings/${o.tenant}`;
    if (!tenantIds.has(o.tenant)) add(`${where}: tenant "${o.tenant}" not found`);
    const listed = o.products.map((p) => p.product);
    for (const p of o.products) {
        if (!productIds.has(p.product)) add(`${where}: product "${p.product}" not found`);
        if (p.from && p.until && p.from > p.until) add(`${where}: ${p.product} "from" is after "until"`);
    }
    for (const dup of duplicates(listed)) add(`${where}: product "${dup}" listed twice`);
}
// Screen files (unresolved) for level, code and home checks.
const baseScreens = new Map<string, Screen>();
for (const id of screenIds) {
    const screen = await safely(`screens/${id}/screen.json`, () => source.screen(id));
    if (screen) baseScreens.set(id, screen);
    for (const dup of duplicates(screen?.actions.map((a) => a.id) ?? []))
        add(`screens/${id}: duplicate action id "${dup}"`);
    if (screen?.flow && !(await source.flow(screen.flow))?.steps.some((s) => s.screens.includes(id)))
        add(`screens/${id}: add "${id}" to a step of config/flows/${screen.flow}.json`);
}
const codes = [...baseScreens.values()].flatMap((s) => (s.code ? [s.code] : []));
for (const dup of duplicates(codes)) add(`screens: duplicate code "${dup}"`);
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
function checkScreen(screen: ResolvedScreen, where: string) {
    const known = screen.nodes;
    try {
        inputsInOrder(screen);
    } catch (error) {
        add(`${where}: ${(error as Error).message}`);
    }
    for (const c of walk(screen)) {
        for (const p of checkComponent(c)) add(`${where}: ${p}`);
        const literal = c.default !== null && typeof c.default !== 'object' ? c.default : undefined;
        if (isInput(c) && literal !== undefined && toType(c.type as InputType, literal) !== literal)
            add(`${where}: "${c.id}" default ${JSON.stringify(literal)} is not a value for a ${c.type}`);
        if (c.area !== undefined && c.parentId)
            add(`${where}: "${c.id}" area only works on top-level sections`);
        // The server finds a call by its operation, so one operation has one "sends" per component.
        const sends = new Map<string, string>();
        for (const e of c.on?.change ?? []) {
            if ('set' in e) {
                const target = known.get(e.set);
                if (!target || !isInput(target)) add(`${where}: "${c.id}" sets unknown input "${e.set}"`);
                else if (target.value !== undefined) add(`${where}: "${c.id}" sets computed "${e.set}"`);
            }
            for (const id of 'call' in e ? (e.fills ?? []) : []) {
                const filled = known.get(id);
                if (!filled || !isInput(filled)) add(`${where}: "${c.id}" fills unknown input "${id}"`);
            }
            if ('call' in e) {
                const own = String(e.sends);
                if ((sends.get(e.call) ?? own) !== own)
                    add(`${where}: "${c.id}" calls "${e.call}" with different "sends"`);
                sends.set(e.call, own);
            }
            for (const id of 'call' in e ? (e.sends ?? []) : []) {
                const sent = known.get(id);
                if (!sent || !isInput(sent)) add(`${where}: "${c.id}" sends unknown input "${id}"`);
            }
            // `clear` may also name data set by the backend (e.g. a calculated result), so it is not checked.
        }
    }
    const actionIds = screen.actions.map((a) => a.id);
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
    const chain = await safely(`tenants/${tenant.id}`, () => readChain(source, tenant.id));
    if (!(await safely(`tenants/${tenant.id}`, () => source.tenant(tenant.id))))
        add(`tenants/${tenant.id}: put the file in config/tenants/ or in its main tenant's folder there`);
    if (!chain?.length) continue;
    if (!inherit(chain).home) add(`tenants/${tenant.id}: no home screen (set "home" on it or its parent)`);
    // Every listed product, whatever its sale dates, so a product that starts selling later is checked too.
    for (const product of [undefined, ...offered(chain, offerings, products).map((p) => p.id)]) {
        // Built here rather than by openWorkspace, which hides products outside their sale dates.
        const scope = { tenant: tenant.id, product, tenants: chain.map((t) => t.id), today: today() };
        const opened = new Map<string, ResolvedScreen>();
        for (const id of screenIds) {
            const resolved = await safely(`${id} (${tenant.id}/${product})`, () =>
                resolveScreen(source, scope, id),
            );
            if (!resolved) continue;
            opened.set(id, resolved.screen);
            views++;
            checkScreen(resolved.screen, `${id} (${tenant.id}/${product ?? '-'})`);
            if (product && walk(resolved.screen).some((c) => c.type === 'product-list'))
                add(`${id}: product-list is only for tenant-level screens`);
        }
        // Opening the next screen would answer 404.
        for (const [id, screen] of opened)
            for (const a of screen.actions)
                for (const { to } of a.next)
                    if (screenIds.includes(to) && !opened.has(to))
                        add(
                            `${id} (${tenant.id}/${product ?? '-'}): action "${a.id}" goes to "${to}", which does not open there; override the action`,
                        );
        // The menu is built without reading screens, so prove every shown entry opens here.
        if (product)
            for (const item of menuFor(menu, scope))
                if (!opened.has(item.id))
                    add(
                        `menu.json: "${item.label}" is shown for ${tenant.id}/${product} but screen "${item.id}" does not open there; narrow its "when"`,
                    );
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
        `${screenIds.length} screens, ${views} resolved views.`,
);
