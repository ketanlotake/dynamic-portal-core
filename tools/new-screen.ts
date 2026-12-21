/**
 * pnpm new:screen <id> "<Title>" [--permission p] [--menu "Label"] [--after <screen> --action <id>]
 * Creates config/screens/<id>/screen.json with a starter section and a Next action.
 */
import { mkdir, readFile, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { args, configRoot, fail } from './lib.ts';

const { positional, options } = args();
const [id, title] = positional;
if (!id || !title || !/^[a-z][a-z0-9-]*$/.test(id))
    fail('Usage: pnpm new:screen <id-in-kebab-case> "<Title>" [--permission p] [--menu "Label"]');
const dir = path.join(configRoot, 'screens', id);
if (
    await access(dir).then(
        () => true,
        () => false,
    )
)
    fail(`config/screens/${id} already exists`);

const screen = {
    id,
    title,
    description: 'TODO: what this screen is for, in one sentence.',
    permission: options.permission ?? 'home:view',
    components: [{ id: 'main', type: 'section', label: title, children: [] }],
    actions: [{ id: 'next', label: 'Next', validate: true, next: [] }],
};
await mkdir(path.join(dir, 'overrides'), { recursive: true });
await writeFile(path.join(dir, 'screen.json'), JSON.stringify(screen, null, 2) + '\n');
await writeFile(path.join(dir, 'overrides', '.gitkeep'), '');
if (options.menu) {
    // The menu is one file; the new entry shows only to roles with the screen's permission.
    const file = path.join(configRoot, 'menu.json');
    const menu = JSON.parse(await readFile(file, 'utf8')) as object[];
    menu.push({
        screen: id,
        label: options.menu,
        order: 100,
        when: { var: '$permissions', has: screen.permission },
    });
    await writeFile(file, JSON.stringify(menu, null, 2) + '\n');
}
console.log(
    `Created config/screens/${id}/screen.json. Add components (docs/catalogue.md), set "next", then run pnpm check:config.`,
);
