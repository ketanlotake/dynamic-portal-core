import type { Failure } from '@portal/engine';

/**
 * How long the browser waits for options or a `call` effect. Longer than the portal needs at most: two
 * backend calls in turn (the saved work, then the operation), each with its own limit (backend.ts).
 */
export const requestTimeout = 25_000;
/** An action asks the backend several things in turn, each with its own limit, so it may take longer. */
export const actionTimeout = 60_000;

/** `status` 200 to 299 with JSON is `ok`; any other answer says what went wrong. */
type Answer<T> = { ok: true; body: T } | { ok: false; status: number; body: Failure };

/**
 * The one way the browser asks the portal server for something: POST with `body`, else GET. Rejects when
 * there is no answer: network failure, `timeout` (ms) over, or `controller` aborted by the caller. The
 * timeout aborts the same controller, so a caller can tell it from a network failure.
 */
export async function request<T>(
    url: string,
    controller: AbortController,
    timeout: number,
    body?: object,
): Promise<Answer<T>> {
    const { signal } = controller;
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
        const post = {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
        };
        const response = await fetch(url, body ? { ...post, signal } : { signal });
        const answer = await response.json().catch(() => undefined);
        signal.throwIfAborted();
        if (response.ok && answer) return { ok: true, body: answer };
        return { ok: false, status: response.status, body: answer ?? { error: 'Unexpected response' } };
    } finally {
        clearTimeout(timer);
    }
}
