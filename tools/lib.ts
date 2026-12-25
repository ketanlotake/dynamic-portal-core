/** Shared by the tools. Paths are built with path.join so Windows and Linux behave the same. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileConfigSource } from '@portal/config-fs';
import type { ConfigSource } from '@portal/engine';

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

/** `--name value` style options plus positional arguments. */
export function args(): { positional: string[]; options: Record<string, string> } {
    const positional: string[] = [];
    const options: Record<string, string> = {};
    const list = process.argv.slice(2);
    for (let i = 0; i < list.length; i++) {
        const a = list[i]!;
        if (a.startsWith('--')) options[a.slice(2)] = list[++i] ?? '';
        else positional.push(a);
    }
    return { positional, options };
}

/** Ids are file names: lower-case letters, digits and dashes. */
export const isId = (id?: string) => !!id && /^[a-z][a-z0-9-]*$/.test(id);

export function fail(message: string): never {
    console.error(message);
    process.exit(1);
}
