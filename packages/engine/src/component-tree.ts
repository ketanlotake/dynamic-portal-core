import type { Values } from './rule-evaluator.ts';
import type { Action, Component, ComponentConfig, Screen } from './schema/screen-schema.ts';

/**
 * A screen's components as a tree of ids plus one map from id to component:
 *
 *   rootIds  ['insured', 'plan']
 *   nodes    'insured' → { type: 'section', childIds: ['firstName', …] }
 *            'firstName' → { type: 'text', parentId: 'insured', childIds: [] }
 *
 * The ids give the order and nesting; the map finds, changes or removes any component directly,
 * without searching the tree. JSON files stay nested, which is easier to write.
 */
export type ComponentNode = ComponentConfig & { parentId?: string; childIds: string[] };
export type ComponentTree = { rootIds: string[]; nodes: Map<string, ComponentNode> };

/** A screen ready to use: shared sections and overrides applied, components as a tree. */
export type ResolvedScreen = Omit<Screen, 'components'> & ComponentTree;

/** What the browser gets of a screen: what it draws and runs. Operations and next screens stay on the server. */
export type BrowserScreen = ComponentTree &
    Pick<Screen, 'id' | 'code' | 'title' | 'subtitle' | 'progress' | 'validations'> & {
        actions: BrowserAction[];
    };
export type BrowserAction = Omit<Action, 'operation' | 'next' | 'fresh' | 'final' | 'description'>;

export function toBrowserScreen(screen: ResolvedScreen, progress?: Screen['progress']): BrowserScreen {
    const { id, code, title, subtitle, validations, rootIds, nodes } = screen;
    const actions = screen.actions.map(
        ({ id, label, kind, variant, validate, confirm, visible, disabled }): BrowserAction => ({
            id,
            label,
            kind,
            variant,
            validate,
            confirm,
            visible,
            disabled,
        }),
    );
    return { id, code, title, subtitle, progress, validations, actions, rootIds, nodes };
}

export function buildComponentTree(components: readonly Component[]): ComponentTree {
    const tree: ComponentTree = { rootIds: [], nodes: new Map() };
    for (const component of components) addComponent(tree, component);
    return tree;
}

function getComponent(tree: ComponentTree, id: string): ComponentNode {
    const node = tree.nodes.get(id);
    if (!node) throw new Error(`"${id}" not found`);
    return node;
}

/** The id list a component is in: its parent's children, or the top level. */
const siblingIds = (tree: ComponentTree, parentId?: string) =>
    parentId === undefined ? tree.rootIds : getComponent(tree, parentId).childIds;

/** Adds a component and its children inside `parentId` (or at the top), after `afterId` (or at the end). */
export function addComponent(tree: ComponentTree, component: Component, parentId?: string, afterId?: string) {
    const { children = [], ...props } = component;
    if (tree.nodes.has(props.id)) throw new Error(`"${props.id}" already exists`);
    const ids = siblingIds(tree, parentId);
    if (afterId !== undefined && !ids.includes(afterId)) throw new Error(`sibling "${afterId}" not found`);
    ids.splice(afterId === undefined ? ids.length : ids.indexOf(afterId) + 1, 0, props.id);
    tree.nodes.set(props.id, { ...props, parentId, childIds: [] });
    for (const child of children) addComponent(tree, child, props.id);
}

/** Removes a component and everything inside it. */
export function removeComponent(tree: ComponentTree, id: string) {
    const { parentId } = getComponent(tree, id);
    const inside = listComponents(tree, [id]);
    const ids = siblingIds(tree, parentId);
    ids.splice(ids.indexOf(id), 1);
    for (const node of inside) tree.nodes.delete(node.id);
}

/** Changes properties of a component; `null` removes one. Its id and place stay (see PatchSchema). */
export function patchComponent(tree: ComponentTree, id: string, props: Values) {
    const node: ComponentNode = { ...getComponent(tree, id), ...props };
    for (const [key, value] of Object.entries(props)) if (value === null) delete node[key];
    tree.nodes.set(id, node);
}

/** Components in screen order, parents before their children. */
export function listComponents(tree: ComponentTree, ids: readonly string[] = tree.rootIds): ComponentNode[] {
    return ids.flatMap((id) => {
        const node = getComponent(tree, id);
        return [node, ...listComponents(tree, node.childIds)];
    });
}
