import { applyOverride, expandSections, listUsedSections } from './screen-overrides.ts';
import { evaluateRule, type RuleInput } from './rule-evaluator.ts';
import type { Action, Component } from './schema/screen-schema.ts';
import type { Brand, MenuEntry, Offering, Product, Tenant } from './schema/tenant-schema.ts';
import {
    buildRuleContext,
    inheritTenantSettings,
    listOfferedProducts,
    findOffering,
    listOverrideScopes,
    type OfferedProduct,
    type Scope,
} from './tenant-scope.ts';
import type { ConfigSource } from './config-source.ts';
import { buildComponentTree, type ResolvedScreen } from './component-tree.ts';

export type Workspace = Readonly<{
    scope: Scope;
    brand: Brand;
    /** The chosen product; undefined on tenant-level screens. */
    product?: OfferedProduct;
    /**
     * Products the tenant sells today, in offering order (the product selection screen lists them).
     * Once a product is chosen: only that one, because the others are not read.
     */
    offeredProducts: readonly OfferedProduct[];
    /** Tenant-level home screen (e.g. product selection). */
    home?: string;
}>;

/**
 * (tenant, product?) → workspace, or undefined when either is unknown or the tenant does not
 * sell the product today. Without a product it is a tenant-level workspace (before a product is
 * chosen). The only place tenant/product access is decided. Reads only this tenant's chain, its
 * offering files, and the chosen product (without one: every product it sells), each once. `today` (YYYY-MM-DD) is the business date.
 */
export async function openWorkspace(
    source: ConfigSource,
    tenantId: string,
    productId: string | undefined,
    today: string,
): Promise<Workspace | undefined> {
    const chain = await readTenantChain(source, tenantId);
    if (chain.length === 0) return undefined;
    const offerings = (await Promise.all(chain.map((t) => source.getOffering(t.id)))).filter(
        (o): o is Offering => !!o,
    );
    const listedProductIds = findOffering(chain, offerings)?.products.map((p) => p.product) ?? [];
    const ids =
        productId === undefined ? listedProductIds : listedProductIds.filter((id) => id === productId);
    const products = (await Promise.all(ids.map((id) => source.getProduct(id)))).filter(
        (p): p is Product => !!p,
    );
    const soldToday = listOfferedProducts(chain, offerings, products, today);
    const product = productId === undefined ? undefined : soldToday.find((p) => p.id === productId);
    if (productId !== undefined && !product) return undefined;
    const { brand, home } = inheritTenantSettings(chain);
    return {
        scope: { tenant: tenantId, product: product?.id, tenants: chain.map((t) => t.id), today },
        brand: { name: tenantId, ...brand },
        product,
        offeredProducts: soldToday,
        home,
    };
}

/** Root-first tenant chain, reading one tenant file per level. Empty when unknown. */
export async function readTenantChain(source: ConfigSource, tenantId: string): Promise<Tenant[]> {
    const chain: Tenant[] = [];
    for (let id: string | undefined = tenantId; id;) {
        const tenant = await source.getTenant(id);
        if (!tenant) return [];
        if (chain.some((t) => t.id === tenant.id)) throw new Error(`Tenant parent loop at "${tenant.id}"`);
        chain.unshift(tenant);
        id = tenant.parent;
    }
    return chain;
}

type ScreenResolution = { screen: ResolvedScreen; applied: string[] };

/**
 * The screen as this scope sees it: the common file plus every override that exists for the
 * scope, weakest first, with its components as a tree (component-tree.ts). Reads only this screen's files. undefined = missing or not available.
 */
export async function resolveScreen(
    source: ConfigSource,
    scope: Scope,
    screenId: string,
): Promise<ScreenResolution | undefined> {
    const [file, existing] = await Promise.all([
        source.getScreen(screenId),
        source.listOverrideScopes(screenId),
    ]);
    // A screen opens only at its own level: tenant screens without a product, product screens with one.
    if (!file || (file.level === 'tenant') !== !scope.product) return undefined;
    const applied = listOverrideScopes(scope).filter((s) => existing.includes(s));
    const overrides = await Promise.all(applied.map((s) => source.getOverride(screenId, s)));
    const { components, ...rest } = file;
    const added = overrides.flatMap((o) => o?.add?.map((a) => a.component) ?? []);
    const sections = await readSections(source, [...components, ...added]);
    let screen = withFileName(`screens/${screenId}/screen.json`, (): ResolvedScreen => {
        return { ...rest, ...buildComponentTree(expandSections(components, sections)) };
    });
    overrides.forEach((override, i) => {
        if (!override) return;
        const file = `screens/${screenId}/overrides/${applied[i]}.json`;
        screen = withFileName(file, () => applyOverride(screen, override, sections));
    });
    return evaluateRule(screen.available, buildRuleContext(scope), true) ? { screen, applied } : undefined;
}

/** Names the config file in the error when `run` fails, as the errors of a file that cannot be read do. */
function withFileName<T>(file: string, run: () => T): T {
    try {
        return run();
    } catch (error) {
        throw new Error(`${file}: ${(error as Error).message}`);
    }
}

/** The progress bar of a screen, from its `flow`. Only pages show it, so only they read the flow. */
export async function getScreenProgress(
    source: ConfigSource,
    { id, flow: flowId, progress }: ResolvedScreen,
) {
    if (!flowId) return progress;
    const flow = await source.getFlow(flowId);
    if (!flow) throw new Error(`${id}: flow "${flowId}" not found (config/flows/)`);
    const current = flow.steps.findIndex((s) => s.screens.includes(id)) + 1;
    return current ? { steps: flow.steps.map((s) => s.label), current } : progress;
}

/** The shared sections a screen uses, each read once, following sections that use others. */
async function readSections(source: ConfigSource, components: readonly Component[]) {
    const found = new Map<string, Component>();
    let ids = new Set(listUsedSections(components));
    while (ids.size) {
        const read = (await Promise.all([...ids].map((id) => source.getSection(id)))).filter((s) => !!s);
        for (const section of read) found.set(section.id, section);
        const missing = ids;
        ids = new Set(listUsedSections(read).filter((id) => !found.has(id) && !missing.has(id)));
    }
    return found;
}

export type MenuItem = Readonly<{ id: string; label: string; order: number; fresh: boolean }>;

/**
 * Menu = the entries of config/menu.json whose `when` matches this scope. No screen is resolved
 * (check:config proves each shown entry opens for that scope).
 */
export function buildMenu(entries: readonly MenuEntry[], scope: Scope): MenuItem[] {
    const context = buildRuleContext(scope);
    return entries
        .filter((e) => evaluateRule(e.when, context, true))
        .map((e) => ({ id: e.screen, label: e.label, order: e.order, fresh: e.fresh }))
        .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
}

/** First `next` entry whose `when` matches; undefined = stay on the screen. */
export function decideNextScreen(action: Action, input: RuleInput): string | undefined {
    return action.next.find((n) => evaluateRule(n.when, input, true))?.to;
}
