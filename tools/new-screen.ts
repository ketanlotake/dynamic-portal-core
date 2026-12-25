/**
 * pnpm new:screen <id> "<Title>" [--from <screen>] [--menu "Label"]
 * Creates config/screens/<id>/screen.json: a copy of --from (its flow, sections, actions), else a plain section.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ScreenSchema } from '@portal/engine';
import {
    parseCommandArguments,
    configRoot,
    exitWithError,
    isId,
    configSource,
    writeConfigFile,
    writeFormattedJson,
    textOption,
} from './tool-helpers.ts';

const usage = 'Usage: pnpm new:screen <id-in-kebab-case> "<Title>" [--from <screen>] [--menu "Label"]';
const { positionals, values: options } = parseCommandArguments(usage, { from: textOption, menu: textOption });
const [id, title] = positionals;
if (!id || !title || !isId(id)) exitWithError(usage);
const dir = path.join(configRoot, 'screens', id);
if (existsSync(dir)) exitWithError(`config/screens/${id} already exists`);

const { from } = options;
if (from && !(await configSource.listScreenIds()).includes(from))
    exitWithError(`config/screens/${from} not found`);
// The file as written, without the defaults a read adds.
const copy: Record<string, unknown> = from
    ? JSON.parse(await readFile(path.join(configRoot, 'screens', from, 'screen.json'), 'utf8'))
    : {
          components: [{ id: 'main', type: 'section', label: title, children: [] }],
          actions: [{ id: 'next', label: 'Next', validate: true, next: [] }],
      };
delete copy.code;
if (options.menu && copy.level === 'tenant')
    exitWithError(`"${from}" is a tenant-level screen; the menu only opens product-level screens`);
const created = await writeConfigFile(['screens', id, 'screen.json'], ScreenSchema, {
    ...{ id, title },
    ...copy,
    ...{ id, title, description: 'TODO: what this screen is for, in one sentence.' },
});
await mkdir(path.join(dir, 'overrides'));
await writeFile(path.join(dir, 'overrides', '.gitkeep'), '');
if (options.menu) {
    // Added as text, so the entries already there keep their layout.
    const menu = (await readFile(path.join(configRoot, 'menu.json'), 'utf8')).trimEnd().replace(/\s*\]$/, '');
    const entry = JSON.stringify({ screen: id, label: options.menu, order: 100 });
    await writeFormattedJson(['menu.json'], `${menu}${menu.endsWith('[') ? '' : ','}\n${entry}\n]`);
}

console.log(`Created ${created}. Next:`);
console.log('- Add components (docs/catalogue.md) and set where the actions go ("next").');
if (copy.flow) console.log(`- Add "${id}" to a step of config/flows/${copy.flow}.json, or remove "flow".`);
const notCopied = from ? await configSource.listOverrideScopes(from) : [];
if (notCopied.length)
    console.log(
        `- Only the common screen was copied. "${from}" also has overrides for: ${notCopied.sort().join(', ')}. ` +
            `Copy those you need from config/screens/${from}/overrides/.`,
    );
console.log('- Run pnpm check:config.');
