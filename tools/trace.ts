import { overrideScopes, type Component, type ConfigSource, type Override, type Scope } from '@portal/engine';

/** Property → the config files that set it, weakest first. The last one wins. */
export type Origins = Map<string, string[]>;

export type Trace = {
    /** Files that make up the screen, weakest first (without the shared sections). */
    files: string[];
    /** `title`, `available`… */
    screen: Origins;
    components: Map<string, Origins>;
    actions: Map<string, Origins>;
    /** File of each cross-field check, in the order of the resolved screen. */
    validations: string[];
    /** Removed component → the override that removed it. */
    removed: Map<string, string>;
};

/** What a component consists of: these say where it is, not how it looks or behaves. */
const structure = ['id', 'use', 'children'];

export const winner = (origins: Origins | undefined, property: string) => origins?.get(property)?.at(-1);

/**
 * Which file each part of a resolved screen comes from, for `pnpm explain` and `pnpm check:config`. The
 * portal never needs this, so it is kept out of the engine. It follows the same steps as `resolveScreen`:
 * shared sections, then per override remove → add → patch → actions. Call it only for a screen that resolves.
 */
export async function traceScreen(source: ConfigSource, scope: Scope, screenId: string): Promise<Trace> {
    const [screen, existing] = await Promise.all([source.screen(screenId), source.overrideScopes(screenId)]);
    if (!screen) throw new Error(`screen "${screenId}" not found`);
    const file = `config/screens/${screenId}/screen.json`;
    const trace: Trace = {
        files: [file],
        screen: new Map(),
        components: new Map(),
        actions: new Map(),
        validations: screen.validations.map(() => file),
        removed: new Map(),
    };
    const parents = new Map<string, string | undefined>();

    const note = (origins: Origins, item: object, from: string) => {
        for (const key of Object.keys(item))
            if (!structure.includes(key)) origins.set(key, [...(origins.get(key) ?? []), from]);
    };

    /** A component with its shared section (which may use others) underneath its own properties. */
    type Read = { id: string; origins: Origins; children: Component[]; childrenFrom: string };
    async function read(component: Component, from: string): Promise<Read> {
        const section = component.use && (await source.section(component.use));
        const shared = section ? await read(section, `config/sections/${component.use}.json`) : undefined;
        const origins = shared?.origins ?? new Map();
        note(origins, component, from);
        return {
            id: component.id ?? shared!.id,
            origins,
            children: component.children ?? shared?.children ?? [],
            childrenFrom: component.children || !shared ? from : shared.childrenFrom,
        };
    }
    async function add(list: readonly Component[], from: string, parent?: string) {
        for (const component of list) {
            const { id, origins, children, childrenFrom } = await read(component, from);
            trace.components.set(id, origins);
            trace.removed.delete(id);
            parents.set(id, parent);
            await add(children, childrenFrom, id);
        }
    }
    function remove(id: string, from: string) {
        for (const [child, parent] of [...parents]) if (parent === id) remove(child, from);
        trace.components.delete(id);
        parents.delete(id);
        trace.removed.set(id, from);
    }
    async function apply(override: Override, from: string) {
        const { title, available } = override;
        note(
            trace.screen,
            { ...(title !== undefined && { title }), ...(available !== undefined && { available }) },
            from,
        );
        for (const id of override.remove ?? []) remove(id, from);
        for (const { component, into } of override.add ?? []) await add([component], from, into);
        for (const [id, props] of Object.entries(override.patch ?? {}))
            note(trace.components.get(id)!, props, from);
        for (const [id, { remove: gone, ...change }] of Object.entries(override.actions ?? {})) {
            const origins = trace.actions.get(id) ?? new Map();
            note(origins, change, from);
            if (gone) trace.actions.delete(id);
            else trace.actions.set(id, origins);
        }
        trace.validations.push(...(override.validations ?? []).map(() => from));
    }

    note(trace.screen, screen, file);
    await add(screen.components, file);
    for (const action of screen.actions) {
        const origins: Origins = new Map();
        note(origins, action, file);
        trace.actions.set(action.id, origins);
    }
    for (const name of overrideScopes(scope).filter((s) => existing.includes(s))) {
        const from = `config/screens/${screenId}/overrides/${name}.json`;
        const override = await source.override(screenId, name);
        trace.files.push(from);
        if (override) await apply(override, from);
    }
    return trace;
}
