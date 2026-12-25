import 'server-only';
import { z } from 'zod';
import type { Values as Data } from '@portal/engine';

/**
 * Typed client for the Spring Boot backend (backend/). The browser never calls the backend:
 * every call goes through this file, with the service key and a correlation id, and every answer is
 * checked against its schema.
 */
const baseUrl = process.env.BACKEND_URL ?? 'http://localhost:8080';
const apiKey = process.env.BACKEND_API_KEY ?? 'local-dev-key';

const Values = z.record(z.string(), z.unknown());

/** What a save changes. */
const WorkSchema = z.object({
    /** What users entered. */
    data: Values,
    /** What operations returned; the browser never decides these. */
    results: Values,
    /** Screen the work has reached; the next screen after an action. */
    screen: z.string(),
    /** Screens that led to it, oldest first (for @back). */
    history: z.array(z.string()),
    /** Set when the work is finished: the data is locked and shown on this screen only. */
    finalScreen: z.string().nullish(),
});
export type Work = z.infer<typeof WorkSchema>;

const InstanceSchema = WorkSchema.extend({
    id: z.string(),
    tenant: z.string(),
    product: z.string(),
    /** Optimistic lock: a save with an old version is rejected (409). */
    version: z.number(),
    updatedAt: z.string(),
});
export type Instance = z.infer<typeof InstanceSchema>;

const OperationAnswer = z.object({ values: Values });
const LookupAnswerSchema = z.object({
    options: z.array(z.object({ value: z.string(), label: z.string() })),
});

export class BackendError extends Error {
    constructor(
        readonly status: number,
        message: string,
    ) {
        super(message);
    }
}

async function call<T>(answer: z.ZodType<T>, method: string, path: string, body?: unknown): Promise<T> {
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
    const checked = answer.safeParse(await response.json().catch(() => undefined));
    if (checked.success) return checked.data;
    console.error(`Unexpected backend answer to ${method} ${path}`, checked.error.issues);
    throw new BackendError(502, 'Unexpected answer from the backend');
}

const q = encodeURIComponent;

export const backend = {
    createInstance: (tenant: string, product: string, work: Work) =>
        call(InstanceSchema, 'POST', '/instances', { tenant, product, ...work }),
    async getInstance(id: string): Promise<Instance | undefined> {
        try {
            return await call(InstanceSchema, 'GET', `/instances/${q(id)}`);
        } catch (error) {
            if (error instanceof BackendError && error.status === 404) return undefined;
            throw error;
        }
    },
    saveInstance: ({ id, version }: Instance, work: Work) =>
        call(InstanceSchema, 'PUT', `/instances/${q(id)}`, { ...work, version }),
    /** Runs a named operation (e.g. illustration.calculate); returns its results. */
    operation: (name: string, body: { tenant: string; product: string; data: Data }) =>
        call(OperationAnswer, 'POST', `/operations/${q(name)}`, body),
    lookup: (name: string, params: Record<string, string>) =>
        call(LookupAnswerSchema, 'GET', `/lookups/${q(name)}?${new URLSearchParams(params)}`),
};
