import type { Action, Component, Override, Screen } from './schema.ts';

function mapTree(nodes: Component[], fn: (node: Component) => Component | null): Component[] {
    const out: Component[] = [];
    for (const node of nodes) {
        const next = fn(node);
        if (!next) continue;
        out.push(next.children ? { ...next, children: mapTree(next.children, fn) } : next);
    }
    return out;
}

function insert(list: Component[], component: Component, after?: string): Component[] {
    const index = after ? list.findIndex((c) => c.id === after) : -1;
    if (after && index < 0) throw new Error(`add: sibling "${after}" not found`);
    const at = after ? index + 1 : list.length;
    return [...list.slice(0, at), component, ...list.slice(at)];
}

/** Every component id in a tree, parents first. */
export function componentIds(nodes: readonly Component[]): string[] {
    return nodes.flatMap((n) => [n.id, ...componentIds(n.children ?? [])]);
}

/**
 * Applies one override to a screen and returns a new screen. Order inside one override:
 * remove → add → patch, then actions. Unknown ids fail loudly, so a typo never passes silently.
 */
export function walk(nodes: readonly Component[]): Component[] {
    return nodes.flatMap((n) => [n, ...walk(n.children ?? [])]);
}

export function applyOverride(screen: Screen, override: Override, source: string): Screen {
    const fail = (msg: string) => {
        throw new Error(`${source}: ${msg}`);
    };
    let components = screen.components;

    const removed = new Set(override.remove ?? []);
    const known = new Set(componentIds(components));
    for (const id of removed) if (!known.has(id)) fail(`remove: "${id}" not found`);
    components = mapTree(components, (n) => (removed.has(n.id) ? null : n));

    for (const { into, after, component } of override.add ?? []) {
        if (componentIds(components).includes(component.id)) fail(`add: "${component.id}" already exists`);
        if (!into) {
            components = insert(components, component, after);
            continue;
        }
        let found = false;
        components = mapTree(components, (n) => {
            if (n.id !== into) return n;
            found = true;
            return { ...n, children: insert(n.children ?? [], component, after) };
        });
        if (!found) fail(`add: parent "${into}" not found`);
    }

    const patches = override.patch ?? {};
    const ids = new Set(componentIds(components));
    for (const id of Object.keys(patches)) if (!ids.has(id)) fail(`patch: "${id}" not found`);
    components = mapTree(components, (n) => (patches[n.id] ? { ...n, ...patches[n.id], id: n.id } : n));

    let actions: Action[] = screen.actions;
    for (const [id, change] of Object.entries(override.actions ?? {})) {
        const { remove, ...rest } = change;
        const existing = actions.find((a) => a.id === id);
        if (remove) {
            if (!existing) fail(`actions: "${id}" not found`);
            actions = actions.filter((a) => a.id !== id);
        } else if (existing) {
            actions = actions.map((a) => (a.id === id ? { ...a, ...rest, id } : a));
        } else {
            if (!rest.label) fail(`actions: new action "${id}" needs a label`);
            actions = [
                ...actions,
                {
                    kind: 'submit',
                    validate: false,
                    next: [],
                    fresh: false,
                    variant: 'contained',
                    ...rest,
                    id,
                } as Action,
            ];
        }
    }

    return {
        ...screen,
        title: override.title ?? screen.title,
        permission: override.permission ?? screen.permission,
        available: override.available ?? screen.available,
        components,
        actions,
        validations: [...screen.validations, ...(override.validations ?? [])],
    };
}

/**
 * Replaces every `{ "use": id }` with the shared section of that id; keys written next to `use`
 * (label, icon, area, visible…) replace the section's own. Shared sections may use others.
 */
export function expandSections(
    nodes: readonly Component[],
    sections: ReadonlyMap<string, Component>,
    trail: readonly string[] = [],
): Component[] {
    return nodes.map((node) => {
        if (node.use) {
            const shared = sections.get(String(node.use));
            if (!shared) throw new Error(`section "${String(node.use)}" not found (config/sections/)`);
            if (trail.includes(shared.id)) throw new Error(`section "${shared.id}" uses itself`);
            const own: Component = { ...node };
            delete own.use;
            const merged: Component = { ...shared, ...own };
            return {
                ...merged,
                children: expandSections(merged.children ?? [], sections, [...trail, shared.id]),
            };
        }
        return node.children ? { ...node, children: expandSections(node.children, sections, trail) } : node;
    });
}

/** Ids of the shared sections a tree uses (not following into the sections themselves). */
export function sectionsUsed(nodes: readonly Component[]): string[] {
    return [...new Set(walk(nodes).flatMap((n) => (n.use ? [String(n.use)] : [])))];
}
