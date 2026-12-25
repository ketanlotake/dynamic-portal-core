/**
 * What a tenant and product get, without running the app, and which file decides it.
 *
 *   pnpm explain <tenant> [product|-]                        screens, overrides, where each action goes
 *   pnpm explain <tenant> <product|-> <screen>               its components, actions and checks, with their files
 *   pnpm explain <tenant> <product|-> <screen> <component>   every property, and why it is shown, required…
 *        --data healthPlan=plus,smoker=true                  with these values entered
 *        --json                                              the final screen as JSON
 *
 * Without a product (or with "-"): the tenant-level screens (e.g. product selection).
 */
import {
    contextOf,
    evaluate,
    fieldsRead,
    isInput,
    isToggle,
    menuFor,
    openWorkspace,
    progressOf,
    read,
    resolveScreen,
    settle,
    startValues,
    today,
    toType,
    walk,
    type Action,
    type InputType,
    type ResolvedScreen,
    type Rule,
    type TreeNode,
} from '@portal/engine';
import { args, fail, source } from './lib.ts';
import { traceScreen, winner, type Origins, type Trace } from './trace.ts';

const usage = 'Usage: pnpm explain <tenant> [product|-] [screen] [component] [--data field=value,…] [--json]';
const { positional, options } = args(usage, { options: ['data'], flags: ['json'] });
const [tenant, productArg, screenId, componentId] = positional;
if (!tenant) fail(usage);
const product = productArg === '-' ? undefined : productArg;

const date = today(process.env.PORTAL_TIME_ZONE || undefined);
const workspace = await openWorkspace(source, tenant, product, date);
if (!workspace) {
    const sells = (await openWorkspace(source, tenant, undefined, date))?.offered.map((p) => p.id);
    fail(
        sells
            ? `Tenant "${tenant}" does not sell "${product}" today. It sells: ${sells.join(', ')}`
            : `Unknown tenant "${tenant}".`,
    );
}
const { scope } = workspace;
const withData = options.data ? `with ${options.data}` : 'with nothing entered (try --data field=value)';

// ------------------------------------------------------------------------- all screens of a tenant and product

async function explainWorkspace() {
    const offered = (await openWorkspace(source, tenant!, undefined, date))?.offered ?? [];
    const menu = product ? menuFor(await source.menu(), scope) : [];
    console.log(`Tenant chain: ${scope.tenants.join(' → ')}`);
    console.log(`Brand:        ${JSON.stringify(workspace!.brand)}`);
    console.log(`Product:      ${workspace!.product?.name ?? '(none: tenant level)'}`);
    console.log(
        `Sells today:  ${offered.map((p) => `${p.id} "${p.name}"${p.until ? ` until ${p.until}` : ''}`).join(', ')}\n`,
    );
    for (const id of await source.screenIds()) {
        const resolved = await resolveScreen(source, scope, id);
        if (!resolved) {
            console.log(`${id}: not available here (${await whyNot(id)})`);
            continue;
        }
        const s = resolved.screen;
        const entry = menu.find((m) => m.id === id);
        const menuText = entry ? `  menu "${entry.label}"` : '';
        console.log(
            `${id}${s.code ? ` (${s.code})` : ''}: "${s.title}"${menuText}${resolved.applied.length ? `  overrides: ${resolved.applied.join(', ')}` : ''}`,
        );
        for (const a of s.actions) {
            const hidden = evaluate(a.visible, contextOf(scope), true) ? '' : '  (hidden here)';
            console.log(`   ${actionText(a)}${hidden}`);
        }
    }
}

const actionText = ({ id, label, kind, operation, next }: Action) => {
    const to = next.map((n) => (n.when ? `${n.to} if ${JSON.stringify(n.when)}` : n.to)).join(', else ');
    return `${id} "${label}"${operation ? ` → op ${operation}` : ''}${kind === 'reset' ? ' (reset)' : ` → ${to || 'stay'}`}`;
};

/** Why a screen does not open for this tenant and product. */
async function whyNot(id: string): Promise<string> {
    const screen = await source.screen(id);
    if (!screen) return `config/screens/${id}/ does not exist`;
    if (screen.level === 'tenant' && product)
        return 'it opens before a product is chosen; use "-" as product';
    if (screen.level === 'product' && !product) return 'it opens in a product';
    return `"available" is not true, set in ${winner((await traceScreen(source, scope, id)).screen, 'available') ?? 'no file'}`;
}

// ------------------------------------------------------------------------------------------------- one screen

async function explainScreen(id: string) {
    const resolved = await resolveScreen(source, scope, id);
    if (!resolved) fail(`Screen "${id}" is not available here: ${await whyNot(id)}.`);
    const { screen } = resolved;
    if (options.json) {
        const progress = await progressOf(source, screen);
        const nodes = Object.fromEntries(screen.nodes);
        console.log(JSON.stringify({ ...screen, progress, nodes }, null, 2));
        return;
    }
    const trace = await traceScreen(source, scope, id);
    const input = valuesOf(screen);
    if (componentId) explainComponent(screen, trace, input, componentId);
    else explainParts(screen, trace, input);
}

/** The values the screen has when `--data` is entered, as the portal works them out. */
function valuesOf(screen: ResolvedScreen) {
    const context = contextOf(scope);
    const entered: Record<string, unknown> = {};
    const known = fieldsRead(walk(screen), screen.actions, screen.validations);
    for (const pair of options.data?.split(',') ?? []) {
        const [id, text = ''] = pair.split(/=(.*)/s);
        const node = screen.nodes.get(id!);
        if (node?.value !== undefined)
            fail(`--data: "${id}" is computed; give the fields it is computed from`);
        if (node && isInput(node)) {
            const value = isToggle(node) && /^(true|false)$/.test(text) ? text === 'true' : text;
            entered[id!] = toType(node.type as InputType, value);
            if (entered[id!] === null && text)
                fail(`--data: "${text}" is not a value for ${id} (${node.type})`);
        } else if (known.includes(id!)) entered[id!] = text;
        else fail(`--data: this screen has and reads no field "${id}"`);
    }
    const start = startValues(screen, entered, context);
    return { ...settle(screen, start, start, context).values, ...context };
}

type Input = ReturnType<typeof valuesOf>;
type State = 'visible' | 'required' | 'disabled';

const isOn = (node: TreeNode, state: State, input: Input) =>
    evaluate(node[state], input, state === 'visible');

/** The nearest section or group around a component that is hidden, which hides the component too. */
function hiddenParent(screen: ResolvedScreen, node: TreeNode, input: Input): TreeNode | undefined {
    const parent = node.parentId === undefined ? undefined : screen.nodes.get(node.parentId);
    if (!parent) return undefined;
    return isOn(parent, 'visible', input) ? hiddenParent(screen, parent, input) : parent;
}

function explainParts(screen: ResolvedScreen, trace: Trace, input: Input) {
    const short = (file: string) => file.replace(`config/screens/${screen.id}/`, '').replace('config/', '');
    console.log(`"${screen.title}"  ← ${short(winner(trace.screen, 'title')!)}\n`);
    console.log(`Files, weakest first; a later one wins:\n${trace.files.map((f) => `   ${f}`).join('\n')}\n`);

    console.log(`Components, ${withData}:`);
    for (const node of walk(screen)) {
        const origins = trace.components.get(node.id)!;
        const from = winner(origins, 'type')!;
        let depth = 1;
        for (let p = node.parentId; p !== undefined; p = screen.nodes.get(p)!.parentId) depth++;
        const states = [
            (!isOn(node, 'visible', input) || hiddenParent(screen, node, input)) && 'hidden',
            isOn(node, 'required', input) && 'required',
            isOn(node, 'disabled', input) && 'disabled',
            node.value !== undefined && 'computed',
        ].filter(Boolean);
        const label = node.label ? ` "${node.label}"` : '';
        console.log(
            `${'   '.repeat(depth)}${node.id} (${node.type})${label}${states.length ? ` [${states.join(', ')}]` : ''}  ← ${short(from)}${changes(origins, from, short)}`,
        );
    }
    for (const [id, file] of trace.removed) console.log(`   ${id}: removed by ${short(file)}`);

    console.log('\nActions:');
    for (const action of screen.actions) {
        const origins = trace.actions.get(action.id)!;
        const from = origins.get('label')![0]!;
        console.log(`   ${actionText(action)}  ← ${short(from)}${changes(origins, from, short)}`);
    }
    if (screen.validations.length) console.log('\nCross-field checks:');
    screen.validations.forEach((v, i) => console.log(`   "${v.message}"  ← ${short(trace.validations[i]!)}`));
    console.log('\nOne component: add its id. The final JSON: add --json.');
}

/** Properties that come from another file than the item itself, e.g. `; label ← overrides/life.json`. */
function changes(origins: Origins, from: string, short: (file: string) => string): string {
    const other = [...origins].filter(([, files]) => files.at(-1) !== from);
    return other.map(([key, files]) => `; ${key} ← ${short(files.at(-1)!)}`).join('');
}

// ---------------------------------------------------------------------------------------------- one component

function explainComponent(screen: ResolvedScreen, trace: Trace, input: Input, id: string) {
    const node = screen.nodes.get(id);
    const origins = trace.components.get(id);
    if (!node || !origins) {
        const removedBy = trace.removed.get(id);
        fail(
            removedBy ? `"${id}" is removed by ${removedBy}` : `"${id}" is not on this screen for this scope`,
        );
    }
    console.log(`${id} (${node.type})${node.parentId ? ` in ${node.parentId}` : ''}\n\nProperties:`);
    for (const [key, files] of origins) {
        const value = node[key] === undefined ? '(removed)' : JSON.stringify(node[key]);
        console.log(`   ${key} = ${value}\n      ← ${files.at(-1)}`);
        for (const file of files.slice(0, -1).reverse()) console.log(`        replaces ${file}`);
    }

    console.log(`\nState, ${withData}:`);
    const parent = hiddenParent(screen, node, input);
    if (parent) console.log(`   visible: no, because "${parent.id}" around it is hidden`);
    else console.log(`   visible: ${reason(node, 'visible', input)}`);
    if (!isInput(node)) return;
    console.log(`   required: ${reason(node, 'required', input)}`);
    console.log(`   disabled: ${reason(node, 'disabled', input)}`);
    if (node.value !== undefined) console.log('   read-only: yes, "value" computes it');
}

/** e.g. `no, because {"var":"healthPlan","eq":"plus"} is not true; healthPlan is empty`. */
function reason(node: TreeNode, state: State, input: Input): string {
    const rule: Rule | undefined = node[state];
    const on = isOn(node, state, input);
    if (rule === undefined) return `${on ? 'yes' : 'no'}, there is no rule`;
    if (typeof rule === 'boolean') return `${on ? 'yes' : 'no'}, always`;
    const text = JSON.stringify(rule);
    const names = new Set([...text.matchAll(/"var":"([^"]+)"/g)].map((m) => m[1]!));
    const values = [...names].map((name) => {
        const value = read(input, name);
        return `${name} is ${value === null || value === undefined || value === '' ? 'empty' : JSON.stringify(value)}`;
    });
    return `${on ? 'yes' : 'no'}, because ${text} is ${on ? '' : 'not '}true; ${values.join(', ')}`;
}

if (screenId) await explainScreen(screenId);
else await explainWorkspace();
