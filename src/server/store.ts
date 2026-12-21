import 'server-only';
import { randomUUID } from 'node:crypto';

/**
 * Data of one running instance (an application in progress), kept on the server.
 * In-memory for the demo; a database implements the same three calls later.
 */
export type Instance = {
    id: string;
    tenant: string;
    product: string;
    data: Record<string, unknown>;
    /** Screens visited, oldest first. */
    history: string[];
};

export interface InstanceStore {
    create(tenant: string, product: string): Promise<Instance>;
    get(id: string): Promise<Instance | undefined>;
    save(instance: Instance): Promise<void>;
}

const memory = ((globalThis as { __instances?: Map<string, Instance> }).__instances ??= new Map());

export const instanceStore: InstanceStore = {
    async create(tenant, product) {
        const instance: Instance = { id: randomUUID(), tenant, product, data: {}, history: [] };
        memory.set(instance.id, instance);
        return structuredClone(instance);
    },
    async get(id) {
        const found = memory.get(id);
        return found ? structuredClone(found) : undefined;
    },
    async save(instance) {
        memory.set(instance.id, structuredClone(instance));
    },
};
