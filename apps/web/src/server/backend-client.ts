import 'server-only';
import { z } from 'zod';
import type { Values as Data } from '@portal/engine';

/**
 * Typed client for the Spring Boot backend (backend/). The browser never calls the backend:
 * every call goes through this file, with the service key, a correlation id and a time limit. Every
 * answer is checked against its schema, and every failure that is not a business answer is logged here.
 */
const baseUrl = process.env.BACKEND_URL ?? 'http://localhost:8080';
const apiKey = process.env.BACKEND_API_KEY ?? 'local-dev-key';
/** How long one backend call may take. Less than the browser waits (ui/portalClient.ts), so the user gets the reason. */
const timeoutMs = 10_000;
/** Answers that are the user's to solve (a rejected value, a newer save): shown on the screen, not logged. */
const businessErrorStatuses = [400, 409, 422];

const ValuesSchema = z.record(z.string(), z.unknown());

/** What a save changes. */
const WorkSchema = z.object({
    /** What users entered. */
    data: ValuesSchema,
    /** What operations returned; the browser never decides these. */
    results: ValuesSchema,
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

const OperationResponseSchema = z.object({ values: ValuesSchema });
const LookupResponseSchema = z.object({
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

async function sendBackendRequest<T>(
    schema: z.ZodType<T>,
    method: string,
    path: string,
    body?: unknown,
    expectedErrorStatuses: readonly number[] = businessErrorStatuses,
): Promise<T> {
    const correlationId = crypto.randomUUID();
    /** The backend writes the same id in its log. Parameters are left out: they may hold personal data. */
    const log = (reason: string, detail?: unknown) =>
        console.error(`Backend ${method} ${path.split('?')[0]} ${reason} [${correlationId}]`, detail ?? '');
    let response: Response;
    let received: unknown;
    try {
        response = await fetch(`${baseUrl}/api/v1${path}`, {
            method,
            headers: {
                'content-type': 'application/json',
                'x-api-key': apiKey,
                'x-correlation-id': correlationId,
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            cache: 'no-store',
            signal: AbortSignal.timeout(timeoutMs),
        });
        // Read here, so the time limit also covers the body. Not JSON = undefined.
        received = await response.json().catch((error: unknown) => {
            if (error instanceof SyntaxError) return undefined;
            throw error;
        });
    } catch (error) {
        const timedOut = error instanceof Error && error.name === 'TimeoutError';
        log(timedOut ? `gave no answer in ${timeoutMs} ms` : 'failed', timedOut ? undefined : error);
        throw new BackendError(502, timedOut ? 'The backend did not answer in time' : 'Backend unavailable');
    }
    if (!response.ok) {
        const problem = (received ?? {}) as { detail?: string; title?: string };
        const message = problem.detail ?? problem.title ?? `Backend error ${response.status}`;
        if (!expectedErrorStatuses.includes(response.status)) log(`answered ${response.status}`, message);
        throw new BackendError(response.status, message);
    }
    const checked = schema.safeParse(received);
    if (checked.success) return checked.data;
    log('gave an unexpected answer', checked.error.issues);
    throw new BackendError(502, 'Unexpected answer from the backend');
}

const encodePathPart = encodeURIComponent;

export const backendClient = {
    createInstance: (tenant: string, product: string, work: Work) =>
        sendBackendRequest(InstanceSchema, 'POST', '/instances', { tenant, product, ...work }),
    async getInstance(id: string): Promise<Instance | undefined> {
        try {
            return await sendBackendRequest(
                InstanceSchema,
                'GET',
                `/instances/${encodePathPart(id)}`,
                undefined,
                [404],
            );
        } catch (error) {
            if (error instanceof BackendError && error.status === 404) return undefined;
            throw error;
        }
    },
    saveInstance: ({ id, version }: Instance, work: Work) =>
        sendBackendRequest(InstanceSchema, 'PUT', `/instances/${encodePathPart(id)}`, { ...work, version }),
    /** Runs a named operation (e.g. illustration.calculate); returns its results. */
    runOperation: (name: string, body: { tenant: string; product: string; data: Data; key?: string }) =>
        sendBackendRequest(OperationResponseSchema, 'POST', `/operations/${encodePathPart(name)}`, body),
    getLookupOptions: (name: string, params: Record<string, string>) =>
        sendBackendRequest(
            LookupResponseSchema,
            'GET',
            `/lookups/${encodePathPart(name)}?${new URLSearchParams(params)}`,
        ),
};
