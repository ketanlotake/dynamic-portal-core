import { z } from 'zod';
import type { Values } from './rules.ts';
import type { Option } from './schema/screen.ts';

/**
 * What the browser and the portal server send each other (/api/<tenant>/<product>/…). The server
 * checks requests with the schemas; the browser imports only the types.
 */
const Data = z.record(z.string(), z.unknown());

/** POST /action: a button was pressed. `data` holds the screen's inputs. */
export const ActionRequestSchema = z.object({
    screen: z.string(),
    action: z.string(),
    /** When the data the screen shows was saved. */
    savedAt: z.string().optional(),
    data: Data.default({}),
});
export type ActionRequest = z.input<typeof ActionRequestSchema>;

/** `next`: screen to open, null = stay. `values`: what the operation returned. */
export type ActionAnswer = { next: string | null; values: Values };

/** POST /call: a component's `{ "call": … }` change effect. */
export const CallRequestSchema = z.object({
    screen: z.string(),
    component: z.string(),
    operation: z.string(),
    data: Data.default({}),
});
export type CallRequest = z.input<typeof CallRequestSchema>;
export type CallAnswer = { values: Values };

/** GET /lookup */
export type LookupAnswer = { options: Option[] };

/** Every answer that is not 200. `fields` / `form`: messages at fields and at the top (status 422). */
export type Failure = { error?: string; fields?: Record<string, string>; form?: string[] };
