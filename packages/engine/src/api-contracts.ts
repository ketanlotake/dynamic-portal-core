import { z } from 'zod';
import type { Values } from './rule-evaluator.ts';
import type { Option } from './schema/screen-schema.ts';

/**
 * What the browser and the portal server send each other (/api/<tenant>/<product>/…). The server
 * checks requests with the schemas; the browser imports only the types.
 */
const DataSchema = z.record(z.string(), z.unknown());

/** POST /action: a button was pressed. `data` holds the screen's inputs. */
export const ActionRequestSchema = z.object({
    screen: z.string(),
    action: z.string(),
    /** When the data the screen shows was saved. */
    savedAt: z.string().optional(),
    data: DataSchema.default({}),
});
export type ActionRequest = z.input<typeof ActionRequestSchema>;

/** Saved values a screen uses, and when they were saved. Both empty for new work. */
export type SavedWork = { saved: Values; savedAt?: string };

/**
 * `next`: screen to open, null = stay. When staying: `work`, the work as it is saved now, or, when
 * the screen has no work any more, `values`: what the operation returned.
 */
export type ActionResponse = { next: string | null; work?: SavedWork; values?: Values };

/** POST /call: a component's `{ "call": … }` change effect. */
export const CallRequestSchema = z.object({
    screen: z.string(),
    component: z.string(),
    operation: z.string(),
    data: DataSchema.default({}),
});
export type CallRequest = z.input<typeof CallRequestSchema>;
export type CallResponse = { values: Values };

/** GET /lookup */
export type LookupResponse = { options: Option[] };

/** Every answer that is not 200. `fields` / `form`: messages at fields and at the top (status 422). */
export type ErrorResponse = { error?: string; fields?: Record<string, string>; form?: string[] };
