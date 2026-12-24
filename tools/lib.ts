/** Shared by the tools. Paths are built with path.join so Windows and Linux behave the same. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileConfigSource } from '@portal/config-fs';

export const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const configRoot = path.join(repo, 'config');
export const source = fileConfigSource(configRoot);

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
