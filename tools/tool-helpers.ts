/** Shared by the tools. Paths are built with path.join so Windows and Linux behave the same. */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import { createFileConfigSource } from '@portal/config-reader';
import { IdSchema, type ConfigSource, type Screen } from '@portal/engine';
import prettier from 'prettier';
import { z } from 'zod';

export const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const configRoot = path.join(repoRoot, 'config');
export const configSource = createFileConfigSource(configRoot);

/**
 * The same source, but each read is done once and its answer used again. Only for a command that reads
 * everything and then ends (check:config); the portal itself reads fresh on every request (ADR 0002).
 */
export function createReadOnceSource(from: ConfigSource): ConfigSource {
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

/** Kinds of options for `args`. */
export const textOption = { type: 'string' } as const;
export const flagOption = { type: 'boolean' } as const;

/**
 * Positional arguments and `--name value`, `--name=value` or `--flag` options. An option that is not
 * listed, or has no value, ends the command: a typing mistake must never be ignored.
 */
export function parseCommandArguments<T extends ParseArgsOptionsConfig>(usage: string, options: T) {
    try {
        return parseArgs({ allowPositionals: true, options });
    } catch (error) {
        return exitWithError(`${(error as Error).message}\n${usage}`);
    }
}

/** Writes a new config file if it is valid, in the format CI checks. Returns its name for messages. */
export async function writeConfigFile<T>(parts: string[], schema: z.ZodType<T>, content: unknown) {
    const name = ['config', ...parts].join('/');
    const wrong = schema.safeParse(content).error;
    if (wrong) exitWithError(`${name} was not created:\n${z.prettifyError(wrong)}`);
    await writeFormattedJson(parts, JSON.stringify(content, null, 2));
    return name;
}

export async function writeFormattedJson(parts: string[], json: string) {
    const file = path.join(configRoot, ...parts);
    await mkdir(path.dirname(file), { recursive: true });
    const style = await prettier.resolveConfig(file);
    await writeFile(file, await prettier.format(json, { ...style, filepath: file }));
}

/** Ids are file names: lower-case letters, digits and dashes. */
export const isId = (id?: string) => IdSchema.safeParse(id).success;

/** Screens that open at one level: before a product is chosen, or in a product. */
export async function listScreensAtLevel(level: Screen['level']): Promise<string[]> {
    const screens = await Promise.all(
        (await configSource.listScreenIds()).map((id) => configSource.getScreen(id)),
    );
    return screens.flatMap((s) => (s?.level === level ? [s.id] : []));
}

export function exitWithError(message: string): never {
    console.error(message);
    process.exit(1);
}
