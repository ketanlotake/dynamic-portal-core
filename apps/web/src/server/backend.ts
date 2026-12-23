import 'server-only';
import type { Option } from '@portal/engine';

/**
 * Typed client for the Spring Boot backend (backend/). The browser never calls the backend:
 * every call goes through this file, with the service key and a correlation id.
 */
const baseUrl = process.env.BACKEND_URL ?? 'http://localhost:8080';
const apiKey = process.env.BACKEND_API_KEY ?? 'local-dev-key';

export type Instance = {
    id: string;
    tenant: string;
    product: string;
    data: Record<string, unknown>;
    /** Screens visited, oldest first (for @back). */
    history: string[];
    /** Optimistic lock: a save with an old version is rejected (409). */
    version: number;
    updatedAt: string;
};

export class BackendError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
    }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
        response = await fetch(`${baseUrl}/api/v1${path}`, {
            method,
            headers: {
                'content-type': 'application/json',
                'x-api-key': apiKey,
                'x-correlation-id': crypto.randomUUID(),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            cache: 'no-store',
        });
    } catch {
        throw new BackendError(502, 'Backend unavailable');
    }
    if (!response.ok) {
        const problem = (await response.json().catch(() => ({}))) as { detail?: string; title?: string };
        throw new BackendError(
            response.status,
            problem.detail ?? problem.title ?? `Backend error ${response.status}`,
        );
    }
    return (await response.json()) as T;
}

const q = encodeURIComponent;

export const backend = {
    createInstance: (tenant: string, product: string) =>
        call<Instance>('POST', '/instances', { tenant, product }),
    async getInstance(id: string): Promise<Instance | undefined> {
        try {
            return await call<Instance>('GET', `/instances/${q(id)}`);
        } catch (error) {
            if (error instanceof BackendError && error.status === 404) return undefined;
            throw error;
        }
    },
    saveInstance: (i: Instance) =>
        call<Instance>('PUT', `/instances/${q(i.id)}`, {
            data: i.data,
            history: i.history,
            version: i.version,
        }),
    /** Runs a named operation (e.g. illustration.calculate); returns values to merge into the data. */
    operation: (
        name: string,
        body: { tenant: string; product: string; instanceId?: string; data: Record<string, unknown> },
    ) => call<{ values: Record<string, unknown> }>('POST', `/operations/${q(name)}`, body),
    lookup: (name: string, params: Record<string, string>) =>
        call<{ options: Option[] }>('GET', `/lookups/${q(name)}?${new URLSearchParams(params)}`),
};
