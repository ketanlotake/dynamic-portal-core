/**
 * pnpm check:config — the definition of "valid". Reads every config file, resolves every screen for
 * every tenant × product and checks references, also of files no screen uses yet. Also enforces
 * governance rules on code. Each file is read once per run. A mistake is reported once, with its file,
 * component and property, and the screens and scopes that show it.
 * Runs in CI on every pull request.
 */
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
    buildTree,
    catalogue,
    checkValue,
    expandSections,
    fieldsRead,
    inherit,
    inputsInOrder,
    isFilled,
    isComponentType,
    isInput,
    menuFor,
    offered,
    overrideScopes,
    propSchema,
    propsOf,
    readChain,
    resolveScreen,
    textField,
    today,
    toType,
    walk,
    type Component,
    type ComponentSpec,
    type InputType,
    type ResolvedScreen,
    type Scope,
    type Screen,
    type Tenant,
    type TreeNode,
} from '@portal/engine';
import { readOnce, repo, source as files } from './tool-helpers.ts';
import { traceScreen, winner, type Trace } from './trace-screen.ts';

const source = readOnce(files);

/** One screen as one tenant and product get it. */
type View = { screen: string; scope: Scope; name: string; applied: readonly string[] };
/** Part of a screen a mistake is in. `names` = the component it names, which an override may have removed. */
type Place = {
    component?: string;
    action?: string;
    check?: { index: number; message: string };
    property?: string;
    names?: string;
};

/** Mistake (`<file>: <text>`) → screen → scopes that show it. */
const problems = new Map<string, Map<string, Set<string>>>();
function add(problem: string, view?: Pick<View, 'screen' | 'name'>) {
    const screens = problems.get(problem) ?? new Map<string, Set<string>>();
    problems.set(problem, screens);
    if (view) screens.set(view.screen, (screens.get(view.screen) ?? new Set()).add(view.name));
}

/**
 * Mistakes in resolved screens. Their files are looked up at the end, so a check without mistakes stays fast.
 * `only` = in this view alone, not in the others built from the same files.
 */
const inViews: { view: View; place: Place; text: string; only?: boolean }[] = [];
const report = (view: View, place: Place, text: string, only?: boolean) =>
    inViews.push({ view, place, text, only });

const messages = (error: unknown) =>
    (error instanceof AggregateError ? error.errors : [error]).flatMap((e) => {
        const message = (e as Error).message;
        const file = /^\S+\.json(?=: )/.exec(message)?.[0];
        // One file can have several mistakes, one on each line.
        return file
            ? message
                  .slice(file.length + 2)
                  .split('\n')
                  .map((line) => `config/${file}: ${line}`)
            : [message];
    });

const duplicates = (list: string[]) => list.filter((x, i) => list.indexOf(x) !== i);

/** Reports the error of `run`, which names its file, and goes on. */
async function safely<T>(run: () => Promise<T>): Promise<T | undefined> {
    try {
        return await run();
    } catch (error) {
        for (const message of messages(error)) add(message);
        return undefined;
    }
}

const [tenants = [], products = [], offerings = [], menu = [], screenIds = [], sections = [], flows = []] =
    await Promise.all([
        safely(() => source.tenants()),
        safely(() => source.products()),
        safely(() => source.offerings()),
        safely(() => source.menu()),
        safely(() => source.screenIds()),
        safely(() => source.sections()),
        safely(() => source.flows()),
    ]);

const idOf = ({ id }: { id: string }) => id;
const tenantIds = new Set(tenants.map(idOf));
const productIds = new Set(products.map((p) => p.id));
const scopes = new Set([
    ...productIds,
    ...tenantIds,
    ...[...tenantIds].flatMap((t) => [...productIds].map((p) => `${t}.${p}`)),
]);
/** Screen files before any override. */
const baseScreens = new Map<string, Screen>();
/** Screen → names of its override files. */
const overrideNames = new Map<string, string[]>();
for (const id of screenIds)
    await safely(async () => {
        const screen = await source.screen(id);
        if (!screen) throw new Error(`screens/${id}/screen.json: not found; add it or delete the folder`);
        baseScreens.set(id, screen);
        overrideNames.set(id, await source.overrideScopes(id));
    });
/** Every override as one text, to find what refers to a file. */
let overrideTexts = '';
for (const [id, names] of overrideNames)
    for (const name of names) overrideTexts += JSON.stringify(await safely(() => source.override(id, name)));

// One broken file would make every screen, tenant or product that uses it look wrong too.
if (problems.size)
    failWith('These files cannot be read as configuration. The other checks run once they can.');

const screenFile = (id: string) => `config/screens/${id}/screen.json`;
const overrideFile = (id: string, name: string) => `config/screens/${id}/overrides/${name}.json`;
/** Sub-tenants are in their main tenant's folder, and a main tenant may be there too. */
const tenantFiles = new Map(
    (await readdir(path.join(repo, 'config', 'tenants'), { recursive: true })).map((file) => [
        path.basename(file, '.json'),
        `config/tenants/${file.replaceAll('\\', '/')}`,
    ]),
);
const fileOf = (tenant: Tenant) => tenantFiles.get(tenant.id)!;

/** Every id is unique, and a main tenant sells something. */
function checkTenantsAndProducts() {
    if (tenantIds.size !== tenants.length) add('config/tenants/: duplicate id');
    if (productIds.size !== products.length) add('config/products/: duplicate id');
    for (const t of tenants) {
        // Both would use the same override file name, so one would silently get the other's changes.
        if (productIds.has(t.id)) add(`${fileOf(t)}: a tenant and a product cannot have the same id`);
        if (t.parent && !tenantIds.has(t.parent))
            add(`${fileOf(t)}: "parent" is "${t.parent}", which does not exist`);
        if (!t.parent && !offerings.some((o) => o.tenant === t.id))
            add(`${fileOf(t)}: a main tenant needs config/offerings/${t.id}.json`);
    }
    for (const e of menu)
        if (!screenIds.includes(e.screen)) add(`config/menu.json: unknown screen "${e.screen}"`);
}

/** Offerings name products that exist, once, and sale dates in order. */
function checkOfferings() {
    for (const o of offerings) {
        const where = `config/offerings/${o.tenant}.json`;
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
function checkSectionsAndFlows() {
    const sectionsById = new Map(sections.map((s) => [s.id, s]));
    for (const { id } of sections)
        try {
            const tree = buildTree(expandSections([{ use: id } as Component], sectionsById));
            for (const c of walk(tree))
                checkComponent(c, (property, text) =>
                    add(
                        `config/sections/${id}.json: component "${c.id}"${property ? `, "${property}"` : ''}: ${text}`,
                    ),
                );
        } catch (error) {
            add(`config/sections/${id}.json: ${(error as Error).message}`);
        }
    for (const f of flows)
        for (const id of f.steps.flatMap((s) => s.screens))
            if (!screenIds.includes(id)) add(`config/flows/${f.id}.json: unknown screen "${id}"`);
}

/** Codes, flows, home screens and tenant-level screens, from the files before any override. */
async function checkScreenFiles() {
    for (const [id, screen] of baseScreens) {
        for (const dup of duplicates(screen.actions.map((a) => a.id)))
            add(`${screenFile(id)}: duplicate action id "${dup}"`);
        if (screen.flow && !(await source.flow(screen.flow))?.steps.some((s) => s.screens.includes(id)))
            add(`${screenFile(id)}: add "${id}" to a step of config/flows/${screen.flow}.json`);
    }
    const codes = [...baseScreens.values()].flatMap((s) => (s.code ? [s.code] : []));
    for (const dup of duplicates(codes)) add(`config/screens/: duplicate code "${dup}"`);
    const checkHome = (file: string, home: string, level: Screen['level']) => {
        const screen = baseScreens.get(home);
        if (!screen) add(`${file}: home screen "${home}" not found`);
        else if (screen.level !== level) add(`${file}: home "${home}" must be a ${level}-level screen`);
    };
    for (const p of products) checkHome(`config/products/${p.id}.json`, p.home, 'product');
    for (const t of tenants) if (t.home) checkHome(fileOf(t), t.home, 'tenant');
    for (const [id, s] of baseScreens) {
        if (s.level !== 'tenant') continue;
        // Tenant-level screens run before a product exists: navigation only, no saved work.
        if (s.needsInstance) add(`${screenFile(id)}: a tenant-level screen cannot need an instance`);
        if (s.actions.some((a) => a.kind === 'submit'))
            add(`${screenFile(id)}: a tenant-level screen cannot have submit actions yet`);
    }
}

/** Every file in config/ has a name and a folder that the portal reads (see config-reader). */
async function checkFiles() {
    const id = '[a-z][a-z0-9-]*';
    const known = new RegExp(
        `^(README\\.md|menu\\.json|(products|offerings|sections|flows)/${id}\\.json|tenants/(${id}/)?${id}\\.json|` +
            `screens/${id}/(screen\\.json|overrides/${id}(\\.${id})?\\.json))$`,
    );
    for (const entry of await readdir(path.join(repo, 'config'), { recursive: true, withFileTypes: true })) {
        const file = path.relative(repo, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/');
        if (entry.isFile() && !entry.name.startsWith('.') && !known.test(file.slice('config/'.length)))
            add(`${file}: the portal does not read this file; see config/README.md for names and folders`);
    }
}

/** Files that nothing refers to. Allowed, because a pull request may prepare them, so only listed. */
function notUsed() {
    const text = JSON.stringify([...baseScreens.values(), sections, menu, products, tenants, offerings]);
    const unused = (kind: string, ids: Iterable<string>, ...keys: string[]) =>
        [...ids]
            .filter((id) => !keys.some((key) => (text + overrideTexts).includes(`"${key}":"${id}"`)))
            .map((id) => `${kind} "${id}"`);
    return [
        ...unused('section', sections.map(idOf), 'use'),
        ...unused('flow', flows.map(idOf), 'flow'),
        ...unused('screen', screenIds, 'to', 'home', 'screen'),
        ...unused('product', productIds, 'product'),
    ];
}

function checkOverrideNames() {
    for (const [id, names] of overrideNames)
        for (const scope of names)
            if (!scopes.has(scope))
                add(`${overrideFile(id, scope)}: "${scope}" is not a product, tenant or tenant.product`);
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

/** Texts in the backend's code; the names of results (e.g. a premium) are among them. */
const backendNames = new Set([...java.matchAll(/"([A-Za-z][\w-]*)"/g)].map((m) => m[1]!));
/** What a screen has and names, once for all views built from the same files. */
type Names = {
    fields: Set<string>;
    /** Kind of value each input keeps, a kept label included. */
    kinds: [id: string, kind: string][];
    /** Fields that a rule, expression, text or `clear` names. */
    named: { id: string; place: Place; verb: string }[];
};
const namesIn = new Map<string, Names>();
/** Views of one tenant and product, whose fields can name each other. */
const together: View[][] = [];
/** Views of overrides for products not sold: their fields may be on any screen. */
const notSold: View[] = [];
/** Fixed options of an input in any view, and the rules that compare it with a value. */
const choices = new Map<string, Set<unknown>>();
const compared: { id: string; to: unknown; view: View; place: Place }[] = [];

const contextIds: Record<string, ReadonlySet<string> | undefined> = {
    $tenant: tenantIds,
    $tenants: tenantIds,
    $product: productIds,
};
const contextNames = [...Object.keys(contextIds), '$today', '$products'];

/** Every `{ "var": "$…" }` must name a context value and compare it with ids that exist. */
function checkContext(item: unknown, report: (text: string) => void) {
    if (typeof item === 'string')
        for (const [, name] of item.matchAll(textField))
            if (name!.startsWith('$') && !contextNames.includes(name!))
                report(`unknown context value "${name}"`);
    if (!item || typeof item !== 'object') return;
    const { var: name, eq, ne, has, in: list } = item as Record<string, unknown>;
    if (typeof name === 'string' && name.startsWith('$')) {
        if (!contextNames.includes(name)) report(`unknown context value "${name}"`);
        const ids = contextIds[name];
        for (const id of [eq, ne, has, ...(Array.isArray(list) ? list : [])])
            if (ids && typeof id === 'string' && !ids.has(id))
                report(`a rule compares ${name} with unknown id "${id}"`);
    }
    for (const inner of Object.values(item)) checkContext(inner, report);
}

/** Reports a rule that compares an input of this screen with a value it can never have. */
function checkCompared(item: unknown, screen: ResolvedScreen, view: View, place: Place) {
    if (!item || typeof item !== 'object') return;
    const { var: id, eq, ne, in: list } = item as Record<string, unknown>;
    const node = typeof id === 'string' ? screen.nodes.get(id) : undefined;
    for (const to of node && isInput(node) ? [eq, ne, ...(Array.isArray(list) ? list : [])] : []) {
        if (to === undefined || to === null) continue;
        if (toType(node!.type as InputType, to) !== to) report(view, place, neverIs(node!.id, to));
        // Another tenant may have more options, so these are compared once all are known.
        else if (node!.options) compared.push({ id: node!.id, to, view, place });
    }
    for (const inner of Object.values(item)) checkCompared(inner, screen, view, place);
}
const neverIs = (id: string, to: unknown) =>
    `compares "${id}" with ${JSON.stringify(to)}, which it can never be`;

/** Notes the fields a screen has and names, and checks its context rules. */
function checkNames(screen: ResolvedScreen, view: View) {
    const { fields, kinds, named }: Names = { fields: new Set(), kinds: [], named: [] };
    namesIn.set(filesOf(view), { fields, kinds, named });
    const note = (path: string, verb: string, place: Place) =>
        named.push({ id: path.split('.')[0]!, place, verb });
    const visit = (value: unknown, place: Place) => {
        checkCompared(value, screen, view, place);
        checkContext(value, (text) => report(view, place, text));
        for (const id of fieldsRead(value)) note(id, 'reads', place);
    };
    for (const c of walk(screen)) {
        for (const [property, value] of Object.entries(c)) visit(value, { component: c.id, property });
        for (const effect of c.on?.change ?? [])
            for (const id of 'clear' in effect ? effect.clear : [])
                note(id, 'clears', { component: c.id, property: 'on' });
        if (isInput(c)) fields.add(c.id);
        if (isInput(c)) kinds.push([c.id, valueKind[c.type] ?? 'text']);
        if (c.keepLabel) kinds.push([`${c.id}Label`, 'kept label']);
        if (c.options)
            choices.set(c.id, new Set([...(choices.get(c.id) ?? []), ...c.options.map((o) => o.value)]));
        if (c.keepLabel) fields.add(`${c.id}Label`);
    }
    for (const a of screen.actions)
        for (const [property, value] of Object.entries(a)) visit(value, { action: a.id, property });
    screen.validations.forEach((v, index) => visit(v, { check: { index, message: v.message } }));
}

async function checkContextRules() {
    checkContext(menu, (text) => add(`config/menu.json: ${text}`));
    // From the files: a mistake here can hide the screen, and then no view would show it.
    for (const [id, s] of baseScreens) {
        checkContext(s.available, (text) => add(`${screenFile(id)}: "available": ${text}`));
        for (const name of overrideNames.get(id) ?? [])
            checkContext((await source.override(id, name))?.available, (text) =>
                add(`${overrideFile(id, name)}: "available": ${text}`),
            );
    }
}

/** Reports one component against the catalogue: unknown type, unknown, missing or wrong properties, children. */
function checkComponent(
    { parentId: _, childIds, ...node }: TreeNode,
    report: (property: string | undefined, text: string) => void,
) {
    const { type } = node;
    if (!isComponentType(type)) return report('type', `unknown type "${type}" (see docs/catalogue.md)`);
    const spec: ComponentSpec = catalogue[type];
    const props = propsOf(type);
    if (childIds.length && !spec.children) report(undefined, `${type} cannot have children`);
    for (const key of Object.keys(node)) if (!(key in props)) report(key, `unknown property for ${type}`);
    // The type's own properties. Those that many types share were checked when the file was read (ComponentSchema).
    for (const [key, prop] of Object.entries(spec.props)) {
        const value = node[key];
        if (value === undefined) {
            if (prop.required) report(key, `is required for ${type}`);
            continue;
        }
        const wrong = propSchema(prop).safeParse(value).error;
        if (wrong)
            report(key, `is ${JSON.stringify(value)}: ${wrong.issues.map((i) => i.message).join('; ')}`);
    }
    if ('optionsFrom' in props && !node.options === !node.optionsFrom)
        report('options', `${type} needs exactly one of "options" or "optionsFrom"`);
}

function checkScreen(screen: ResolvedScreen, view: View) {
    const isInputId = (id: string) => isInput(screen.nodes.get(id) ?? { id, type: '' });
    try {
        inputsInOrder(screen);
    } catch (error) {
        report(view, {}, (error as Error).message);
    }
    for (const c of walk(screen)) {
        const at = (property: string | undefined, text: string, names?: string) =>
            report(view, { component: c.id, property, names }, text);
        if (c.optionsFrom && !lookups.has(c.optionsFrom.lookup))
            at('optionsFrom', `unknown lookup "${c.optionsFrom.lookup}" (no such @Bean in backend/)`);
        checkComponent(c, at);
        const literal = typeof c.default !== 'object' ? c.default : undefined;
        if (isInput(c) && literal !== undefined && toType(c.type as InputType, literal) !== literal)
            at('default', `${JSON.stringify(literal)} is not a value for a ${c.type}`);
        else if (isInput(c) && isFilled(literal)) {
            const wrong = checkValue(literal, c);
            if (wrong) at('default', `is ${JSON.stringify(literal)}: ${wrong}`);
        }
        if (c.area !== undefined && c.parentId) at('area', 'only works on top-level sections');
        // The server finds a call by its operation, so one operation has one "sends" per component.
        const sends = new Map<string, string>();
        for (const e of c.on?.change ?? []) {
            if ('set' in e) {
                if (!isInputId(e.set)) at('on', `sets unknown input "${e.set}"`, e.set);
                else if (screen.nodes.get(e.set)?.value !== undefined) at('on', `sets computed "${e.set}"`);
            }
            if (!('call' in e)) continue;
            for (const id of e.fills ?? []) if (!isInputId(id)) at('on', `fills unknown input "${id}"`, id);
            if (!operations.has(e.call))
                at('on', `calls unknown operation "${e.call}" (no such @Bean in backend/)`);
            const own = String(e.sends);
            if ((sends.get(e.call) ?? own) !== own) at('on', `calls "${e.call}" with different "sends"`);
            sends.set(e.call, own);
            for (const id of e.sends ?? []) if (!isInputId(id)) at('on', `sends unknown input "${id}"`, id);
        }
    }
    const actionIds = screen.actions.map((a) => a.id);
    for (const { id: action, operation, next } of screen.actions) {
        if (operation && !operations.has(operation))
            report(
                view,
                { action, property: 'operation' },
                `unknown operation "${operation}" (no such @Bean in backend/)`,
            );
        for (const { to } of next)
            if (to !== '@back' && !screenIds.includes(to))
                report(view, { action, property: 'next' }, `goes to unknown screen "${to}"`);
    }
    screen.validations.forEach((v, index) => {
        const check = { index, message: v.message };
        if (v.field && !screen.nodes.has(v.field))
            report(view, { check, names: v.field }, `is on unknown field "${v.field}"`);
        for (const a of v.actions ?? [])
            if (!actionIds.includes(a)) report(view, { check }, `names unknown action "${a}"`);
    });
}

let views = 0;
/** Views built from the same screen and override files. */
const alike = new Map<string, View[]>();
const filesOf = ({ screen, applied }: View) => [screen, ...applied].join(' ');
const chains = new Map<string, Tenant[]>();
/** Overrides that apply in some view, as `<screen>/<scope>`. */
const used = new Set<string>();

/** Resolves and checks one screen for one scope. `broken` = it has a mistake that stops it from resolving. */
async function checkView(id: string, scope: Scope, name: string) {
    let resolved;
    try {
        resolved = await resolveScreen(source, scope, id);
    } catch (error) {
        for (const message of messages(error)) add(message, { screen: id, name });
        return { broken: true };
    }
    if (!resolved) return { broken: false };
    const { screen, applied } = resolved;
    const view: View = { screen: id, scope, name, applied };
    checkScreen(screen, view);
    const same = alike.get(filesOf(view)) ?? [];
    // The same files name the same fields for every tenant.
    if (!same.length) checkNames(screen, view);
    same.push(view);
    alike.set(filesOf(view), same);
    return { broken: false, screen, view };
}

/** Every screen as every tenant gets it, for every product it sells, and where actions and menu lead. */
async function checkViews() {
    for (const tenant of tenants) {
        let chain: Tenant[];
        try {
            chain = await readChain(source, tenant.id);
        } catch (error) {
            add(`${fileOf(tenant)}: ${(error as Error).message}`);
            continue;
        }
        if (!chain.length) continue;
        chains.set(tenant.id, chain);
        if (!inherit(chain).home) add(`${fileOf(tenant)}: no home screen (set "home" on it or its parent)`);
        // Every listed product, whatever its sale dates, so a product that starts selling later is checked too.
        for (const product of [undefined, ...offered(chain, offerings, products).map((p) => p.id)]) {
            // Built here rather than by openWorkspace, which hides products outside their sale dates.
            const scope = { tenant: tenant.id, product, tenants: chain.map((t) => t.id), today: today() };
            const name = `${tenant.id}/${product ?? '-'}`;
            const opened = new Map<string, { screen: ResolvedScreen; view: View }>();
            /** Their own mistake is reported; that they do not open is only a result of it. */
            const broken = new Set<string>();
            for (const id of screenIds) {
                const result = await checkView(id, scope, name);
                if (result.broken) broken.add(id);
                if ((baseScreens.get(id)?.level === 'tenant') === !product)
                    for (const s of overrideScopes(scope)) used.add(`${id}/${s}`);
                if (!result.screen) continue;
                opened.set(id, result);
                views++;
                const list = product && walk(result.screen).find((c) => c.type === 'product-list');
                const place = list && { component: list.id, property: 'type' };
                if (place) report(result.view, place, 'product-list is only for tenant-level screens');
            }
            together.push([...opened.values()].map((o) => o.view));
            const opens = (id: string) => opened.has(id) || broken.has(id) || !screenIds.includes(id);
            const home = product ? products.find((p) => p.id === product)?.home : inherit(chain).home;
            const homeFile = product ? `config/products/${product}.json` : fileOf(tenant);
            if (home && !opens(home))
                add(`${homeFile}: home "${home}" does not open there`, { screen: home, name });
            const needsWork = (id: string) => baseScreens.get(id)?.needsInstance;
            if (home && needsWork(home)) add(`${homeFile}: home "${home}" needs data from earlier screens`);
            // Opening the next screen would answer 404.
            for (const { screen, view } of opened.values())
                for (const { id: action, next, fresh } of screen.actions)
                    for (const { to } of next.filter((n) => !opens(n.to) || (fresh && needsWork(n.to))))
                        report(
                            view,
                            { action, property: 'next' },
                            `goes to "${to}", which does not open there; override the action`,
                        );
            // The menu is built without reading screens, so prove every shown entry opens here.
            for (const item of product ? menuFor(menu, scope) : [])
                if (!opens(item.id) || needsWork(item.id))
                    add(
                        `config/menu.json: "${item.label}" is shown where screen "${item.id}" does not open; narrow its "when"`,
                        { screen: item.id, name },
                    );
        }
    }
}

/** Overrides for a product the tenant does not sell (yet): checked as if it did. */
async function checkUnusedOverrides() {
    for (const [id, base] of baseScreens)
        for (const name of overrideNames.get(id) ?? []) {
            if (used.has(`${id}/${name}`) || !scopes.has(name)) continue;
            if (base.level === 'tenant') {
                add(
                    `${overrideFile(id, name)}: never used, a tenant-level screen opens before a product is chosen`,
                );
                continue;
            }
            const [tenant, product] = productIds.has(name) ? ['', name] : name.split('.');
            const chain = chains.get(tenant!) ?? [];
            const scope = { tenant: tenant!, product, tenants: chain.map((t) => t.id), today: today() };
            const { view } = await checkView(id, scope, `${name} (not sold)`);
            if (view) notSold.push(view);
        }
}

/** What an input's value is; the types left out keep a text. */
const valueKind: Record<string, string> = {
    number: 'number',
    date: 'date',
    checkbox: 'yes/no',
    switch: 'yes/no',
};

/**
 * Work is saved by field id, so an id that several screens of one tenant and product use must keep the
 * same kind of value on each of them.
 */
function checkReuse(views: readonly View[]) {
    const first = new Map<string, { kind: string; screen: string }>();
    for (const view of views)
        for (const [id, kind] of namesIn.get(filesOf(view))!.kinds) {
            const other = first.get(id);
            if (!other) first.set(id, { kind, screen: view.screen });
            else if (other.kind !== kind)
                report(
                    view,
                    { component: id },
                    `keeps a ${kind}, but "${id}" on screen "${other.screen}" is a ${other.kind}; use another id`,
                    true,
                );
        }
}

/** Every field a screen names is an input this tenant and product have, or a result of the backend. */
function checkFieldsNamed() {
    // A screen that failed above has not shown its fields, and a component of an unknown type is no input.
    if (problems.size || inViews.some(({ place }) => place.property === 'type')) return;
    const fieldsOf = (views: readonly View[]) =>
        new Set(views.flatMap((view) => [...namesIn.get(filesOf(view))!.fields]));
    const anywhere = new Set([...namesIn.values()].flatMap(({ fields }) => [...fields]));
    const check = (views: readonly View[], fields: ReadonlySet<string>) => {
        for (const view of views)
            for (const { id, place, verb } of namesIn.get(filesOf(view))!.named) {
                if (fields.has(id) || (backendNames.has(id) && !anywhere.has(id))) continue;
                const where = anywhere.has(id)
                    ? 'which this tenant and product have on no screen'
                    : 'which is no input on any screen and no value named in backend/';
                report(view, place, `${verb} "${id}", ${where}`, true);
            }
    };
    for (const views of together) check(views, fieldsOf(views));
    for (const views of together) checkReuse(views);
    check(notSold, anywhere);
    for (const { id, to, view, place } of compared)
        if (!choices.get(id)!.has(to)) report(view, place, neverIs(id, to));
}

/** Business names belong in config/, never in code: a tenant or product id in source is a bug. */
async function checkCode() {
    const codeDirs = ['packages/engine/src', 'packages/ui/src', 'packages/config-reader/src', 'apps/web/src'];
    const names = [...tenantIds, ...productIds].filter((n) => n.length > 2);
    for (const dir of codeDirs)
        for (const { file, text } of await sourceFiles(dir, /\.(ts|tsx)$/))
            for (const name of names)
                if (new RegExp(`['"\`]${name}['"\`.]`).test(text))
                    add(`${file}: mentions "${name}"; tenant and product names belong in config/`);
}

// ------------------------------------------------------------------------------------------------ report

/** Adds the mistakes found in resolved screens, each with the file it is in. */
async function addProblemsInViews() {
    const traces = new Map<string, Trace>();
    for (const { view, place, text, only } of inViews) {
        const files = filesOf(view);
        const trace = traces.get(files) ?? (await traceScreen(source, view.scope, view.screen));
        traces.set(files, trace);
        const { component, action, check, property, names } = place;
        const origins = trace.components.get(component!) ?? trace.actions.get(action!);
        const file =
            (property && winner(origins, property)) ??
            winner(origins, component ? 'type' : 'label') ??
            trace.validations[check?.index ?? -1] ??
            screenFile(view.screen);
        const where = [
            component && `component "${component}"`,
            action && `action "${action}"`,
            check && `check "${check.message}"`,
            property && `"${property}"`,
        ];
        const removedBy = names && trace.removed.get(names);
        const cause = removedBy ? ` (removed by ${removedBy})` : '';
        const at = where.filter(Boolean).join(', ');
        const problem = at + (at && !text.startsWith('is ') ? ': ' : ' ') + text;
        for (const { screen, name } of (!only && alike.get(files)) || [view])
            add(`${file}: ${problem}${cause}`, { screen, name });
    }
}

/** Prints every mistake under its file, with the screens and scopes that show it, and ends. */
function failWith(note?: string): never {
    const byFile = new Map<string, string[]>();
    for (const [problem, screens] of problems) {
        const [, file = 'config/', text = problem] = /^(\S+): (.*)$/s.exec(problem) ?? [];
        const seen = [...screens].map(([screen, names]) => {
            const list = [...names];
            const more = list.length > 4 ? ` and ${list.length - 4} more` : '';
            return `\n      in screen ${screen}: ${list.slice(0, 4).join(', ')}${more}`;
        });
        if (seen.length > 4) seen.splice(4, Infinity, `\n      and in ${seen.length - 4} more screens`);
        byFile.set(file, [...(byFile.get(file) ?? []), `   ${text}${seen.join('')}`]);
    }
    console.error(`check:config found ${problems.size} problem(s):\n`);
    for (const [file, texts] of byFile) console.error(`${file}\n${texts.join('\n')}\n`);
    if (note) console.error(note);
    process.exit(1);
}

checkTenantsAndProducts();
checkOfferings();
checkSectionsAndFlows();
await checkScreenFiles();
checkOverrideNames();
await checkFiles();
await checkContextRules();
await checkViews();
await checkUnusedOverrides();
checkFieldsNamed();
await addProblemsInViews();
await checkCode();

if (problems.size) failWith();
console.log(
    `Config OK: ${tenants.length} tenants (${tenants.filter((t) => t.parent).length} sub-tenants), ${products.length} products, ` +
        `${screenIds.length} screens, ${views} resolved views.`,
);
const unused = notUsed();
if (unused.length) console.log(`Not used yet: ${unused.join(', ')}.`);
