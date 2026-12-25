import { ActionSchema, type Component, type Override } from './schema/screen-schema.ts';
import { addComponent, patchComponent, removeComponent, type ResolvedScreen } from './component-tree.ts';

/**
 * Applies one override and returns the changed screen; the tree is changed in place, so pass a tree
 * built for this request. Order: remove → add → patch, then actions. Unknown ids fail loudly, so a
 * typo never passes silently. Added components may use shared `sections` like the screen itself.
 */
export function applyOverride(
    screen: ResolvedScreen,
    override: Override,
    sections: ReadonlyMap<string, Component>,
): ResolvedScreen {
    for (const id of override.remove ?? []) removeComponent(screen, id);
    for (const { component, into, after } of override.add ?? [])
        for (const added of expandSections([component], sections)) addComponent(screen, added, into, after);
    for (const [id, props] of Object.entries(override.patch ?? {})) patchComponent(screen, id, props);

    const actions = new Map(screen.actions.map((a) => [a.id, a]));
    for (const [id, { remove, ...change }] of Object.entries(override.actions ?? {})) {
        const existing = actions.get(id);
        if (!existing && !change.label)
            throw new Error(`action "${id}" not found (a new action needs a label)`);
        if (remove) actions.delete(id);
        else actions.set(id, existing ? { ...existing, ...change } : ActionSchema.parse({ ...change, id }));
    }

    return {
        ...screen,
        title: override.title ?? screen.title,
        available: override.available ?? screen.available,
        actions: [...actions.values()],
        validations: [...screen.validations, ...(override.validations ?? [])],
    };
}

/**
 * Replaces every `{ "use": id }` with the shared section of that id; keys written next to `use`
 * (label, icon, area, visible…) replace the section's own. Shared sections may use others.
 */
export function expandSections(
    components: readonly Component[],
    sections: ReadonlyMap<string, Component>,
    trail: readonly string[] = [],
): Component[] {
    return components.map(({ use, ...own }) => {
        const shared = use ? sections.get(use) : undefined;
        if (use && !shared) throw new Error(`section "${use}" not found (config/sections/)`);
        if (use && trail.includes(use)) throw new Error(`section "${use}" uses itself`);
        const merged = { ...shared, ...own } as Component;
        const inside = use ? [...trail, use] : trail;
        return { ...merged, children: expandSections(merged.children ?? [], sections, inside) };
    });
}

/** Ids of the shared sections used (not following into the sections themselves). */
export function listUsedSections(components: readonly Component[]): string[] {
    return components.flatMap((c) => [...(c.use ? [c.use] : []), ...listUsedSections(c.children ?? [])]);
}
