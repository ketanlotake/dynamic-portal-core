/** Shared by the tools. Paths are built with path.join so Windows and Linux behave the same. */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileConfigSource } from '@portal/config-fs';
import { tenantChain, type Scope } from '@portal/engine';

export const repo = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const configRoot = path.join(repo, 'config');
export const source = fileConfigSource(configRoot);

export async function scopeOf(tenant: string, product: string | undefined, role?: string): Promise<Scope> {
    const [tenants, roles] = await Promise.all([source.tenants(), source.roles()]);
    return {
        tenant,
        product,
        role: role ?? roles[0]?.id ?? '',
        tenants: tenantChain(tenants, tenant).map((t) => t.id),
    };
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

export function fail(message: string): never {
    console.error(message);
    process.exit(1);
}
