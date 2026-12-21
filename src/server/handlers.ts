import 'server-only';
import type { Instance } from './store.ts';
import type { Workspace } from '@/core/resolve.ts';

/**
 * Server work an action can name with `"handler"`. A handler gets the instance (data already
 * saved) and returns values to merge into it. Keep business code here, never in screen JSON.
 */
export type Handler = (instance: Instance, workspace: Workspace) => Promise<Record<string, unknown>>;

export const handlers: Readonly<Record<string, Handler>> = {
    /** Gives the application a reference number and marks it submitted. */
    async submit(instance, workspace) {
        const ref = `${workspace.scope.tenant}-${workspace.scope.product}-${instance.id.slice(0, 8)}`.toUpperCase();
        return { reference: ref, submittedAt: new Date().toISOString(), status: 'submitted' };
    },
    /** Placeholder premium: the shape of a real pricing call, not real pricing. */
    async quote(instance) {
        const base = Number(instance.data.sumAssured ?? 0) / 1000;
        const age = Number(instance.data.age ?? 30);
        const factor = instance.data.smoker === true ? 1.5 : 1;
        return { premium: Math.round(base * (1 + age / 50) * factor * 100) / 100 };
    },
};
