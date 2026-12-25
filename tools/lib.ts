/** Shared by the tools. Paths are built with path.join so Windows and Linux behave the same. */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { fileConfigSource } from '@portal/config-fs';
import { Id, type ConfigSource, type Screen } from '@portal/engine';
import prettier from 'prettier';
import { z } from 'zod';

export const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const configRoot = path.join(repo, 'config');
export const source = fileConfigSource(configRoot);

/**
 * The same source, but each read is done once and its answer used again. Only for a command that reads
 * everything and then ends (check:config); the portal itself reads fresh on every request (ADR 0002).
 */
export function readOnce(from: ConfigSource): ConfigSource {
    const answers = new Map<string, unknown>();
    const once = ([name, read]: [string, (...ids: string[]) => unknown]) => [
        name,
        (...ids: string[]) => {
            const key = [name, ...ids].join(' ');
            if (!answers.has(key)) answers.set(key, read(...ids));
            return answers.get(key);
        },
    ];
    return Object.fromEntries(Object.entries(from).map(once)) as ConfigSource;
}

/**
 * Positional arguments, `--name value` or `--name=value` options, and `--name` flags. An option that is
 * not listed, or has no value, ends the command: a typing mistake must never be ignored.
 */
export function args<Option extends string = never, Flag extends string = never>(
    usage: string,
    { options = [], flags = [] }: { options?: Option[]; flags?: Flag[] } = {},
) {
    const named = (names: string[], type: 'string' | 'boolean') => names.map((name) => [name, { type }]);
    try {
        const { positionals, values } = parseArgs({
            allowPositionals: true,
            options: Object.fromEntries([...named(options, 'string'), ...named(flags, 'boolean')]),
        });
        return {
            positional: positionals,
            options: values as Partial<Record<Option, string> & Record<Flag, boolean>>,
        };
    } catch (error) {
        return fail(`${(error as Error).message}\n${usage}`);
    }
}

/** Writes a new config file if it is valid, in the format CI checks. Returns its name for messages. */
export async function writeConfig<T>(parts: string[], schema: z.ZodType<T>, content: unknown) {
    const name = ['config', ...parts].join('/');
    const wrong = schema.safeParse(content).error;
    if (wrong) fail(`${name} was not created:\n${z.prettifyError(wrong)}`);
    await writeFormatted(parts, JSON.stringify(content, null, 2));
    return name;
}

export async function writeFormatted(parts: string[], json: string) {
    const file = path.join(configRoot, ...parts);
    await mkdir(path.dirname(file), { recursive: true });
    const style = await prettier.resolveConfig(file);
    await writeFile(file, await prettier.format(json, { ...style, filepath: file }));
}

/** Ids are file names: lower-case letters, digits and dashes. */
export const isId = (id?: string) => Id.safeParse(id).success;

/** Screens that open at one level: before a product is chosen, or in a product. */
export async function screensAt(level: Screen['level']): Promise<string[]> {
    const screens = await Promise.all((await source.screenIds()).map((id) => source.screen(id)));
    return screens.flatMap((s) => (s?.level === level ? [s.id] : []));
}

export function fail(message: string): never {
    console.error(message);
    process.exit(1);
}
