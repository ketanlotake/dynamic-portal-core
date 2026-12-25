/**
 * pnpm check:config — the definition of "valid". Reads every config file, resolves every screen for
 * every tenant × product and checks references, also of files no screen uses yet. Also enforces
 * governance rules on code. Each file is read once per run.
 * Runs in CI on every pull request.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import {
    buildTree,
    catalogue,
    expandSections,
    fieldsRead,
    inherit,
    inputsInOrder,
    isComponentType,
    isInput,
    menuFor,
    offered,
    overrideScopes,
    propSchema,
    propsOf,
    readChain,
    resolveScreen,
    today,
    toType,
    walk,
    type Component,
    type ComponentSpec,
    type InputType,
    type ResolvedScreen,
    type Screen,
    type Tenant,
    type TreeNode,
} from '@portal/engine';
import { readOnce, repo, source as files } from './lib.ts';

const source = readOnce(files);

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

const [tenants = [], products = [], offerings = [], menu = [], screenIds = [], sections = [], flows = []] =
    await Promise.all([
        safely('tenants', () => source.tenants()),
        safely('products', () => source.products()),
        safely('offerings', () => source.offerings()),
        safely('menu.json', () => source.menu()),
        safely('screens', () => source.screenIds()),
        safely('sections', () => source.sections()),
        safely('flows', () => source.flows()),
    ]);

const tenantIds = new Set(tenants.map((t) => t.id));
const productIds = new Set(products.map((p) => p.id));
const scopes = new Set([
    ...productIds,
    ...tenantIds,
    ...[...tenantIds].flatMap((t) => [...productIds].map((p) => `${t}.${p}`)),
]);
/** Screen files before any override. */
const baseScreens = new Map<string, Screen>();
for (const id of screenIds)
    await safely(`screens/${id}/screen.json`, async () => {
        const screen = await source.screen(id);
        if (!screen) throw new Error('not found; add it or delete the folder');
        baseScreens.set(id, screen);
    });

/** Every id is unique, and a main tenant sells something. */
function checkTenantsAndProducts() {
    if (tenantIds.size !== tenants.length) add('tenants: duplicate id');
    if (productIds.size !== products.length) add('products: duplicate id');
    for (const t of tenants) {
        // Both would use the same override file name, so one would silently get the other's changes.
        if (productIds.has(t.id)) add(`tenants/${t.id}: a tenant and a product cannot have the same id`);
        if (t.parent && !tenantIds.has(t.parent)) add(`tenants/${t.id}: parent "${t.parent}" not found`);
        if (!t.parent && !offerings.some((o) => o.tenant === t.id))
            add(`tenants/${t.id}: a main tenant needs config/offerings/${t.id}.json`);
    }
    for (const e of menu) if (!screenIds.includes(e.screen)) add(`menu.json: unknown screen "${e.screen}"`);
}

/** Offerings name products that exist, once, and sale dates in order. */
function checkOfferings() {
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
}

/** Also those that no screen uses yet. */
async function checkSectionsAndFlows() {
    const sectionsById = new Map(sections.map((s) => [s.id, s]));
    for (const { id } of sections)
        await safely(`sections/${id}.json`, async () =>
            buildTree(expandSections([{ use: id } as Component], sectionsById)),
        );
    for (const f of flows)
        for (const id of f.steps.flatMap((s) => s.screens))
            if (!screenIds.includes(id)) add(`flows/${f.id}.json: unknown screen "${id}"`);
}

/** Codes, flows, home screens and tenant-level screens, from the files before any override. */
async function checkScreenFiles() {
    for (const id of screenIds) {
        const screen = baseScreens.get(id);
        if (!screen) continue;
        for (const dup of duplicates(screen.actions.map((a) => a.id)))
            add(`screens/${id}: duplicate action id "${dup}"`);
        if (screen.flow && !(await source.flow(screen.flow))?.steps.some((s) => s.screens.includes(id)))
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
        else if (home.level !== 'tenant')
            add(`tenants/${t.id}: home "${t.home}" must be a tenant-level screen`);
    }
    for (const [id, s] of baseScreens) {
        if (s.level !== 'tenant') continue;
        // Tenant-level screens run before a product exists: navigation only, no saved work.
        if (s.needsInstance) add(`screens/${id}: a tenant-level screen cannot need an instance`);
        if (s.actions.some((a) => a.kind === 'submit'))
            add(`screens/${id}: a tenant-level screen cannot have submit actions yet`);
    }
}

async function checkOverrideNames() {
    for (const id of screenIds)
        for (const scope of (await safely(id, () => source.overrideScopes(id))) ?? [])
            if (!scopes.has(scope))
                add(
                    `screens/${id}/overrides/${scope}.json: "${scope}" is not a product, tenant or tenant.product`,
                );
}

// ---------------------------------------------------------------- names used by screens and the menu
async function sourceFiles(dir: string, type: RegExp): Promise<{ file: string; text: string }[]> {
    const names = (await readdir(path.join(repo, dir), { recursive: true })).filter((f) => type.test(f));
    return Promise.all(
        names.map(async (f) => ({
            file: `${dir}/${f.replaceAll('\\', '/')}`,
            text: await readFile(path.join(repo, dir, f), 'utf8'),
        })),
    );
}

// Backend beans screens can name: @Bean("<name>") Operation / Lookup, with or without other annotations between.
const java = (await sourceFiles('backend/src/main/java', /\.java$/)).map((f) => f.text).join('\n');
const beans = (kind: string) => {
    const bean = new RegExp(
        `@Bean\\("([^"]+)"\\)\\s+(?:@\\w+(?:\\([^)]*\\))?\\s+)*(?:public\\s+)?${kind}\\s`,
        'g',
    );
    return new Set([...java.matchAll(bean)].map((m) => m[1]!));
};
const operations = beans('Operation');
const lookups = beans('Lookup');

/** Fields that hold a value somewhere: inputs of any screen, and values named in the backend (results). */
const fields = new Set([...java.matchAll(/"([A-Za-z][\w-]*)"/g)].map((m) => m[1]!));
/** Field a rule, expression or text reads → the first place that does. Checked once all fields are known. */
const reads = new Map<string, string>();

const contextIds: Record<string, ReadonlySet<string> | undefined> = {
    $tenant: tenantIds,
    $tenants: tenantIds,
    $product: productIds,
};
const contextNames = [...Object.keys(contextIds), '$today', '$products'];

/** Every `{ "var": "$…" }` must name a context value and compare it with ids that exist. */
function checkContext(item: unknown, where: string) {
    if (!item || typeof item !== 'object') return;
    const { var: name, eq, ne, has, in: list } = item as Record<string, unknown>;
    if (typeof name === 'string' && name.startsWith('$')) {
        if (!contextNames.includes(name)) add(`${where}: unknown context value "${name}"`);
        const ids = contextIds[name];
        for (const id of [eq, ne, has, ...(Array.isArray(list) ? list : [])])
            if (ids && typeof id === 'string' && !ids.has(id))
                add(`${where}: a rule compares ${name} with unknown id "${id}"`);
    }
    for (const inner of Object.values(item)) checkContext(inner, where);
}

/** Notes the fields a screen has and reads, and checks its context rules. */
function checkNames(screen: ResolvedScreen, where: string) {
    const components = walk(screen);
    const parts = [components, screen.actions, screen.validations];
    checkContext(parts, where);
    for (const id of fieldsRead(parts)) if (!reads.has(id)) reads.set(id, where);
    for (const c of components) {
        if (isInput(c)) fields.add(c.id);
        if (c.keepLabel) fields.add(`${c.id}Label`);
    }
}

async function checkContextRules() {
    checkContext(menu, 'menu.json');
    // From the files: a mistake here can hide the screen, and then no view would show it.
    for (const [id, s] of baseScreens) {
        checkContext(s.available, `screens/${id}`);
        for (const name of (await safely(id, () => source.overrideScopes(id))) ?? []) {
            const override = await source.override(id, name).catch(() => undefined); // reported with its views
            checkContext(override?.available, `screens/${id}/overrides/${name}.json`);
        }
    }
}

/** Problems with one component against the catalogue (unknown type, unknown, missing or wrong properties, children). */
function checkComponent({ parentId: _, childIds, ...node }: TreeNode): string[] {
    const { id, type } = node;
    if (!isComponentType(type)) return [`unknown component type "${type}" (see docs/catalogue.md)`];
    const spec: ComponentSpec = catalogue[type];
    const props = propsOf(type);
    const found: string[] = [];
    if (childIds.length && !spec.children) found.push(`"${id}": ${type} cannot have children`);
    for (const key of Object.keys(node))
        if (!(key in props)) found.push(`"${id}": unknown property "${key}" for ${type}`);
    // The type's own properties. Those that many types share were checked when the file was read (ComponentSchema).
    for (const [key, prop] of Object.entries(spec.props)) {
        const value = node[key];
        if (value === undefined) {
            if (prop.required) found.push(`"${id}": ${type} needs "${key}"`);
            continue;
        }
        const wrong = propSchema(prop).safeParse(value).error;
        if (wrong) found.push(`"${id}": "${key}" is ${JSON.stringify(value)}: ${z.prettifyError(wrong)}`);
    }
    if ('optionsFrom' in props && !node.options === !node.optionsFrom)
        found.push(`"${id}": ${type} needs exactly one of "options" or "optionsFrom"`);
    return found;
}

function checkScreen(screen: ResolvedScreen, where: string) {
    const known = screen.nodes;
    try {
        inputsInOrder(screen);
    } catch (error) {
        add(`${where}: ${(error as Error).message}`);
    }
    for (const c of walk(screen)) {
        if (c.optionsFrom && !lookups.has(c.optionsFrom.lookup))
            add(
                `${where}: "${c.id}" uses unknown lookup "${c.optionsFrom.lookup}" (no such @Bean in backend/)`,
            );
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
                if (!operations.has(e.call))
                    add(
                        `${where}: "${c.id}" calls unknown operation "${e.call}" (no such @Bean in backend/)`,
                    );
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
    for (const { id, operation } of screen.actions)
        if (operation && !operations.has(operation))
            add(`${where}: action "${id}" runs unknown operation "${operation}" (no such @Bean in backend/)`);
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
/** Screen + overrides whose names were checked; the same files hold the same names for every tenant. */
const named = new Set<string>();
const chains = new Map<string, Tenant[]>();
/** Overrides that apply in some view, as `<screen>/<scope>`. */
const used = new Set<string>();

/** Every screen as every tenant gets it, for every product it sells, and where actions and menu lead. */
async function checkViews() {
    for (const tenant of tenants) {
        const chain = await safely(`tenants/${tenant.id}`, () => readChain(source, tenant.id));
        if (!(await safely(`tenants/${tenant.id}`, () => source.tenant(tenant.id))))
            add(`tenants/${tenant.id}: put the file in config/tenants/ or in its main tenant's folder there`);
        if (!chain?.length) continue;
        chains.set(tenant.id, chain);
        if (!inherit(chain).home)
            add(`tenants/${tenant.id}: no home screen (set "home" on it or its parent)`);
        // Every listed product, whatever its sale dates, so a product that starts selling later is checked too.
        for (const product of [undefined, ...offered(chain, offerings, products).map((p) => p.id)]) {
            // Built here rather than by openWorkspace, which hides products outside their sale dates.
            const scope = { tenant: tenant.id, product, tenants: chain.map((t) => t.id), today: today() };
            const opened = new Map<string, ResolvedScreen>();
            for (const id of screenIds) {
                const resolved = await safely(`${id} (${tenant.id}/${product})`, () =>
                    resolveScreen(source, scope, id),
                );
                if ((baseScreens.get(id)?.level === 'tenant') === !product)
                    for (const s of overrideScopes(scope)) used.add(`${id}/${s}`);
                if (!resolved) continue;
                opened.set(id, resolved.screen);
                views++;
                const where = `${id} (${tenant.id}/${product ?? '-'})`;
                checkScreen(resolved.screen, where);
                const key = [id, ...resolved.applied].join(' ');
                if (!named.has(key)) checkNames(resolved.screen, where);
                named.add(key);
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
}

/** Overrides for a product the tenant does not sell (yet): checked as if it did. */
async function checkUnusedOverrides() {
    for (const [id, base] of baseScreens)
        for (const name of (await safely(id, () => source.overrideScopes(id))) ?? []) {
            if (used.has(`${id}/${name}`) || !scopes.has(name)) continue;
            if (base.level === 'tenant') {
                add(
                    `screens/${id}/overrides/${name}.json: never used, a tenant-level screen opens before a product is chosen`,
                );
                continue;
            }
            const [tenant, product] = productIds.has(name) ? ['', name] : name.split('.');
            const chain = chains.get(tenant!) ?? [];
            const scope = { tenant: tenant!, product, tenants: chain.map((t) => t.id), today: today() };
            const where = `${id} (${name}, not sold)`;
            const resolved = await safely(where, () => resolveScreen(source, scope, id));
            if (!resolved) continue;
            checkScreen(resolved.screen, where);
            checkNames(resolved.screen, where);
        }
}

function checkFieldsRead() {
    // A screen that failed above has not shown its fields.
    if (problems.length) return;
    for (const [id, where] of reads)
        if (!fields.has(id.split('.')[0]!))
            add(`${where}: reads "${id}", which is no input on any screen and no value named in backend/`);
}

/** Business names belong in config/, never in code: a tenant or product id in source is a bug. */
async function checkCode() {
    const codeDirs = ['packages/engine/src', 'packages/ui/src', 'packages/config-fs/src', 'apps/web/src'];
    const names = [...tenantIds, ...productIds].filter((n) => n.length > 2);
    for (const dir of codeDirs)
        for (const { file, text } of await sourceFiles(dir, /\.(ts|tsx)$/))
            for (const name of names)
                if (new RegExp(`['"\`]${name}['"\`.]`).test(text))
                    add(`${file}: mentions "${name}"; tenant and product names belong in config/`);
}

checkTenantsAndProducts();
checkOfferings();
await checkSectionsAndFlows();
await checkScreenFiles();
await checkOverrideNames();
await checkContextRules();
await checkViews();
await checkUnusedOverrides();
checkFieldsRead();
await checkCode();

const unique = [...new Set(problems)];
if (unique.length) {
    console.error(`check:config found ${unique.length} problem(s):\n\n${unique.join('\n\n')}`);
    process.exit(1);
}
console.log(
    `Config OK: ${tenants.length} tenants (${tenants.filter((t) => t.parent).length} sub-tenants), ${products.length} products, ` +
        `${screenIds.length} screens, ${views} resolved views.`,
);
