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
    buildRuleContext,
    evaluateRule,
    referencedFields,
    isInput,
    isToggle,
    buildMenu,
    openWorkspace,
    getScreenProgress,
    readValue,
    resolveScreen,
    applyInputStates,
    getInitialValues,
    getBusinessDate,
    convertToInputType,
    listComponents,
    type Action,
    type InputType,
    type ResolvedScreen,
    type Rule,
    type ComponentNode,
} from '@portal/engine';
import {
    parseCommandArguments,
    exitWithError,
    flagOption,
    configSource,
    textOption,
} from './tool-helpers.ts';
import { traceScreen, findDecidingFile, type Origins, type ScreenTrace } from './trace-screen.ts';

const usage = 'Usage: pnpm explain <tenant> [product|-] [screen] [component] [--data field=value,…] [--json]';
const { positionals, values: options } = parseCommandArguments(usage, { data: textOption, json: flagOption });
const [tenant, productArg, screenId, componentId] = positionals;
if (!tenant) exitWithError(usage);
const product = productArg === '-' ? undefined : productArg;

const businessDate = getBusinessDate(process.env.PORTAL_TIME_ZONE || undefined);
const workspace = await openWorkspace(configSource, tenant, product, businessDate);
if (!workspace) {
    const sells = (await openWorkspace(configSource, tenant, undefined, businessDate))?.offeredProducts.map(
        (p) => p.id,
    );
    exitWithError(
        sells
            ? `Tenant "${tenant}" does not sell "${product}" today. It sells: ${sells.join(', ')}`
            : `Unknown tenant "${tenant}".`,
    );
}
const { scope } = workspace;
const enteredDataText = options.data
    ? `with ${options.data}`
    : 'with nothing entered (try --data field=value)';

// ------------------------------------------------------------------------- all screens of a tenant and product

async function explainWorkspace() {
    const offered =
        (await openWorkspace(configSource, tenant!, undefined, businessDate))?.offeredProducts ?? [];
    const menu = product ? buildMenu(await configSource.getMenu(), scope) : [];
    console.log(`Tenant chain: ${scope.tenants.join(' → ')}`);
    console.log(`Brand:        ${JSON.stringify(workspace!.brand)}`);
    console.log(`Product:      ${workspace!.product?.name ?? '(none: tenant level)'}`);
    console.log(
        `Sells today:  ${offered.map((p) => `${p.id} "${p.name}"${p.until ? ` until ${p.until}` : ''}`).join(', ')}\n`,
    );
    for (const id of await configSource.listScreenIds()) {
        const resolved = await resolveScreen(configSource, scope, id);
        if (!resolved) {
            console.log(`${id}: not available here (${await explainWhyUnavailable(id)})`);
            continue;
        }
        const s = resolved.screen;
        const entry = menu.find((m) => m.id === id);
        const menuText = entry ? `  menu "${entry.label}"` : '';
        console.log(
            `${id}${s.code ? ` (${s.code})` : ''}: "${s.title}"${menuText}${resolved.applied.length ? `  overrides: ${resolved.applied.join(', ')}` : ''}`,
        );
        for (const a of s.actions) {
            const hidden = evaluateRule(a.visible, buildRuleContext(scope), true) ? '' : '  (hidden here)';
            console.log(`   ${describeAction(a)}${hidden}`);
        }
    }
}

const describeAction = ({ id, label, kind, operation, next }: Action) => {
    const to = next.map((n) => (n.when ? `${n.to} if ${JSON.stringify(n.when)}` : n.to)).join(', else ');
    return `${id} "${label}"${operation ? ` → op ${operation}` : ''}${kind === 'reset' ? ' (reset)' : ` → ${to || 'stay'}`}`;
};

/** Why a screen does not open for this tenant and product. */
async function explainWhyUnavailable(id: string): Promise<string> {
    const screen = await configSource.getScreen(id);
    if (!screen) return `config/screens/${id}/ does not exist`;
    if (screen.level === 'tenant' && product)
        return 'it opens before a product is chosen; use "-" as product';
    if (screen.level === 'product' && !product) return 'it opens in a product';
    return `"available" is not true, set in ${findDecidingFile((await traceScreen(configSource, scope, id)).screen, 'available') ?? 'no file'}`;
}

// ------------------------------------------------------------------------------------------------- one screen

async function explainScreen(id: string) {
    const resolved = await resolveScreen(configSource, scope, id);
    if (!resolved) exitWithError(`Screen "${id}" is not available here: ${await explainWhyUnavailable(id)}.`);
    const { screen } = resolved;
    if (options.json) {
        const progress = await getScreenProgress(configSource, screen);
        const nodes = Object.fromEntries(screen.nodes);
        console.log(JSON.stringify({ ...screen, progress, nodes }, null, 2));
        return;
    }
    const trace = await traceScreen(configSource, scope, id);
    const input = calculateValues(screen);
    if (componentId) explainComponent(screen, trace, input, componentId);
    else explainWholeScreen(screen, trace, input);
}

/** The values the screen has when `--data` is entered, as the portal works them out. */
function calculateValues(screen: ResolvedScreen) {
    const context = buildRuleContext(scope);
    const entered: Record<string, unknown> = {};
    const known = referencedFields(listComponents(screen), screen.actions, screen.validations);
    for (const pair of options.data?.split(',') ?? []) {
        const [id, text = ''] = pair.split(/=(.*)/s);
        const node = screen.nodes.get(id!);
        if (node?.value !== undefined)
            exitWithError(`--data: "${id}" is computed; give the fields it is computed from`);
        if (node && isInput(node)) {
            const value = isToggle(node) && /^(true|false)$/.test(text) ? text === 'true' : text;
            entered[id!] = convertToInputType(node.type as InputType, value);
            if (entered[id!] === null && text)
                exitWithError(`--data: "${text}" is not a value for ${id} (${node.type})`);
        } else if (known.includes(id!)) entered[id!] = text;
        else exitWithError(`--data: this screen has and reads no field "${id}"`);
    }
    const start = getInitialValues(screen, entered, context);
    return { ...applyInputStates(screen, start, start, context).values, ...context };
}

type ScreenInput = ReturnType<typeof calculateValues>;
type ComponentState = 'visible' | 'required' | 'disabled';

const isStateOn = (node: ComponentNode, state: ComponentState, input: ScreenInput) =>
    evaluateRule(node[state], input, state === 'visible');

/** The nearest section or group around a component that is hidden, which hides the component too. */
function findHiddenParent(
    screen: ResolvedScreen,
    node: ComponentNode,
    input: ScreenInput,
): ComponentNode | undefined {
    const parent = node.parentId === undefined ? undefined : screen.nodes.get(node.parentId);
    if (!parent) return undefined;
    return isStateOn(parent, 'visible', input) ? findHiddenParent(screen, parent, input) : parent;
}

function explainWholeScreen(screen: ResolvedScreen, trace: ScreenTrace, input: ScreenInput) {
    const short = (file: string) => file.replace(`config/screens/${screen.id}/`, '').replace('config/', '');
    /** The file, and the properties that come from another one, e.g. `← screen.json; label ← overrides/life.json`. */
    const from = (origins: Origins, file: string) =>
        `← ${short(file)}` +
        [...origins]
            .map(([key, files]) => (files.at(-1) === file ? '' : `; ${key} ← ${short(files.at(-1)!)}`))
            .join('');
    console.log(`"${screen.title}"  ← ${short(findDecidingFile(trace.screen, 'title')!)}\n`);
    console.log(`Files, weakest first; a later one wins:\n${trace.files.map((f) => `   ${f}`).join('\n')}\n`);

    console.log(`Components, ${enteredDataText}:`);
    for (const node of listComponents(screen)) {
        const origins = trace.components.get(node.id)!;
        let depth = 1;
        for (let p = node.parentId; p !== undefined; p = screen.nodes.get(p)!.parentId) depth++;
        const states = [
            (!isStateOn(node, 'visible', input) || findHiddenParent(screen, node, input)) && 'hidden',
            isStateOn(node, 'required', input) && 'required',
            isStateOn(node, 'disabled', input) && 'disabled',
            node.value !== undefined && 'computed',
        ].filter(Boolean);
        const label = node.label ? ` "${node.label}"` : '';
        console.log(
            `${'   '.repeat(depth)}${node.id} (${node.type})${label}${states.length ? ` [${states.join(', ')}]` : ''}  ${from(origins, findDecidingFile(origins, 'type')!)}`,
        );
    }
    for (const [id, file] of trace.removed) console.log(`   ${id}: removed by ${short(file)}`);

    console.log('\nActions:');
    for (const action of screen.actions) {
        const origins = trace.actions.get(action.id)!;
        console.log(`   ${describeAction(action)}  ${from(origins, origins.get('label')![0]!)}`);
    }
    if (screen.validations.length) console.log('\nCross-field checks:');
    screen.validations.forEach((v, i) => console.log(`   "${v.message}"  ← ${short(trace.validations[i]!)}`));
    console.log('\nOne component: add its id. The final JSON: add --json.');
}

// ---------------------------------------------------------------------------------------------- one component

function explainComponent(screen: ResolvedScreen, trace: ScreenTrace, input: ScreenInput, id: string) {
    const node = screen.nodes.get(id);
    const origins = trace.components.get(id);
    if (!node || !origins) {
        const removedBy = trace.removed.get(id);
        exitWithError(
            removedBy ? `"${id}" is removed by ${removedBy}` : `"${id}" is not on this screen for this scope`,
        );
    }
    console.log(`${id} (${node.type})${node.parentId ? ` in ${node.parentId}` : ''}\n\nProperties:`);
    for (const [key, files] of origins) {
        const value = node[key] === undefined ? '(removed)' : JSON.stringify(node[key]);
        console.log(`   ${key} = ${value}\n      ← ${files.at(-1)}`);
        for (const file of files.slice(0, -1).reverse()) console.log(`        replaces ${file}`);
    }

    console.log(`\nState, ${enteredDataText}:`);
    const parent = findHiddenParent(screen, node, input);
    if (parent) console.log(`   visible: no, because "${parent.id}" around it is hidden`);
    else console.log(`   visible: ${explainState(node, 'visible', input)}`);
    if (!isInput(node)) return;
    console.log(`   required: ${explainState(node, 'required', input)}`);
    console.log(`   disabled: ${explainState(node, 'disabled', input)}`);
    if (node.value !== undefined) console.log('   read-only: yes, "value" computes it');
}

/** e.g. `no, because {"var":"healthPlan","eq":"plus"} is not true; healthPlan is empty`. */
function explainState(node: ComponentNode, state: ComponentState, input: ScreenInput): string {
    const rule: Rule | undefined = node[state];
    const on = isStateOn(node, state, input);
    if (rule === undefined) return `${on ? 'yes' : 'no'}, there is no rule`;
    if (typeof rule === 'boolean') return `${on ? 'yes' : 'no'}, always`;
    const text = JSON.stringify(rule);
    const names = new Set([...text.matchAll(/"var":"([^"]+)"/g)].map((m) => m[1]!));
    const values = [...names].map((name) => {
        const value = readValue(input, name);
        return `${name} is ${value === null || value === undefined || value === '' ? 'empty' : JSON.stringify(value)}`;
    });
    return `${on ? 'yes' : 'no'}, because ${text} is ${on ? '' : 'not '}true; ${values.join(', ')}`;
}

if (screenId) await explainScreen(screenId);
else await explainWorkspace();
