/**
 * pnpm explain <tenant> [product|-] [screen]
 * Without a product (or with "-"): the tenant-level screens (e.g. product selection).
 * Shows what that tenant and product get, without running the app: tenant chain, brand, every
 * screen with its override files and where each action goes; with a screen, its final JSON.
 */
import {
    menuFor,
    contextOf,
    evaluate,
    openWorkspace,
    progressOf,
    resolveScreen,
    today,
} from '@portal/engine';
import { args, fail, source } from './lib.ts';

const { positional } = args();
const [tenant, productArg, screenId] = positional;
if (!tenant) fail('Usage: pnpm explain <tenant> [product|-] [screen]');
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
const { scope, brand } = workspace;
const offered = (await openWorkspace(source, tenant, undefined, date))?.offered ?? [];
const menu = product ? menuFor(await source.menu(), scope) : [];

console.log(`Tenant chain: ${scope.tenants.join(' → ')}`);
console.log(`Brand:        ${JSON.stringify(brand)}`);
console.log(`Product:      ${workspace.product?.name ?? '(none: tenant level)'}`);
console.log(
    `Sells today:  ${offered.map((p) => `${p.id} "${p.name}"${p.until ? ` until ${p.until}` : ''}`).join(', ')}\n`,
);

if (screenId) {
    const resolved = await resolveScreen(source, scope, screenId);
    if (!resolved) fail(`Screen "${screenId}" does not exist or is not available here.`);
    console.log(`Overrides applied: ${resolved.applied.join(' → ') || 'none'}\n`);
    console.log(
        JSON.stringify(
            {
                ...resolved.screen,
                progress: await progressOf(source, resolved.screen),
                nodes: Object.fromEntries(resolved.screen.nodes),
            },
            null,
            2,
        ),
    );
} else {
    for (const id of await source.screenIds()) {
        const resolved = await resolveScreen(source, scope, id);
        if (!resolved) {
            console.log(`${id}: not available here`);
            continue;
        }
        const s = resolved.screen;
        const entry = menu.find((m) => m.id === id);
        const menuText = entry ? `  menu "${entry.label}"` : '';
        console.log(
            `${id}${s.code ? ` (${s.code})` : ''}: "${s.title}"${menuText}${resolved.applied.length ? `  overrides: ${resolved.applied.join(', ')}` : ''}`,
        );
        for (const a of s.actions) {
            const to =
                a.next.map((n) => (n.when ? `${n.to} if ${JSON.stringify(n.when)}` : n.to)).join(', else ') ||
                'stay';
            const hidden =
                a.visible !== undefined && !evaluate(a.visible, contextOf(scope), true)
                    ? '  (hidden here)'
                    : '';
            console.log(
                `   ${a.id} "${a.label}"${a.operation ? ` → op ${a.operation}` : ''}${a.kind === 'reset' ? ' (reset)' : ` → ${to}`}${hidden}`,
            );
        }
    }
}
