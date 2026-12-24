import 'server-only';
import { NextResponse } from 'next/server';
import { BackendError } from './backend.ts';

export type Params = { params: Promise<{ tenant: string; product: string }> };

export const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

/** Runs a handler and maps backend failures to clean answers (no stack traces to the browser). */
export async function guarded(handler: () => Promise<Response>): Promise<Response> {
    try {
        return await handler();
    } catch (error) {
        if (error instanceof BackendError) {
            // A business rule the backend rejected is shown on the screen like a validation message.
            if (error.status === 400 || error.status === 422)
                return NextResponse.json({ fields: {}, form: [error.message] }, { status: 422 });
            return fail(error.status === 409 ? 409 : 502, error.message);
        }
        console.error(error);
        return fail(500, 'Unexpected error');
    }
}
