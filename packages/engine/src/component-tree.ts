import type { Values } from './rule-evaluator.ts';
import type { Action, Component, ComponentProps, Screen } from './schema/screen-schema.ts';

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
export type TreeNode = ComponentProps & { parentId?: string; childIds: string[] };
export type Tree = { rootIds: string[]; nodes: Map<string, TreeNode> };

/** A screen ready to use: shared sections and overrides applied, components as a tree. */
export type ResolvedScreen = Omit<Screen, 'components'> & Tree;

/** What the browser gets of a screen: what it draws and runs. Operations and next screens stay on the server. */
export type BrowserScreen = Tree &
    Pick<Screen, 'id' | 'code' | 'title' | 'subtitle' | 'progress' | 'validations'> & {
        actions: BrowserAction[];
    };
export type BrowserAction = Omit<Action, 'operation' | 'next' | 'fresh' | 'final' | 'description'>;

export function forBrowser(screen: ResolvedScreen, progress?: Screen['progress']): BrowserScreen {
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

export function buildTree(components: readonly Component[]): Tree {
    const tree: Tree = { rootIds: [], nodes: new Map() };
    for (const component of components) addNode(tree, component);
    return tree;
}

function nodeOf(tree: Tree, id: string): TreeNode {
    const node = tree.nodes.get(id);
    if (!node) throw new Error(`"${id}" not found`);
    return node;
}

/** The id list a component is in: its parent's children, or the top level. */
const siblingIds = (tree: Tree, parentId?: string) =>
    parentId === undefined ? tree.rootIds : nodeOf(tree, parentId).childIds;

/** Adds a component and its children inside `parentId` (or at the top), after `afterId` (or at the end). */
export function addNode(tree: Tree, component: Component, parentId?: string, afterId?: string) {
    const { children = [], ...props } = component;
    if (tree.nodes.has(props.id)) throw new Error(`"${props.id}" already exists`);
    const ids = siblingIds(tree, parentId);
    if (afterId !== undefined && !ids.includes(afterId)) throw new Error(`sibling "${afterId}" not found`);
    ids.splice(afterId === undefined ? ids.length : ids.indexOf(afterId) + 1, 0, props.id);
    tree.nodes.set(props.id, { ...props, parentId, childIds: [] });
    for (const child of children) addNode(tree, child, props.id);
}

/** Removes a component and everything inside it. */
export function removeNode(tree: Tree, id: string) {
    const { parentId } = nodeOf(tree, id);
    const inside = walk(tree, [id]);
    const ids = siblingIds(tree, parentId);
    ids.splice(ids.indexOf(id), 1);
    for (const node of inside) tree.nodes.delete(node.id);
}

/** Changes properties of a component; `null` removes one. Its id and place stay (see PatchSchema). */
export function patchNode(tree: Tree, id: string, props: Values) {
    const node: TreeNode = { ...nodeOf(tree, id), ...props };
    for (const [key, value] of Object.entries(props)) if (value === null) delete node[key];
    tree.nodes.set(id, node);
}

/** Components in screen order, parents before their children. */
export function walk(tree: Tree, ids: readonly string[] = tree.rootIds): TreeNode[] {
    return ids.flatMap((id) => {
        const node = nodeOf(tree, id);
        return [node, ...walk(tree, node.childIds)];
    });
}
