import { NextResponse } from 'next/server';
import {
    acceptValues,
    ActionRequestSchema,
    contextOf,
    dataToSave,
    decideNext,
    evaluate,
    isInput,
    isValid,
    validateScreen,
    type ActionAnswer,
} from '@portal/engine';
import { openScreen } from '@/server/access.ts';
import { backend } from '@/server/backend.ts';
import {
    currentInstance,
    instanceFor,
    leaveCurrentInstance,
    pathTo,
    redirectFor,
    setCurrentInstance,
} from '@/server/current.ts';
import { fail, guarded, refuse, type Params } from '@/server/http.ts';
import { chosenOptions } from '@/server/options.ts';

/**
 * The one endpoint every screen action posts to. The server repeats every check the browser did:
 * access → action allowed → computed values → validation → backend operation → next screen → save.
 * From the browser it takes only the screen's own inputs (engine/values.ts).
 */
export const POST = (request: Request, { params }: Params) =>
    guarded(async () => {
        const { tenant, product } = await params;
        const body = ActionRequestSchema.safeParse(await request.json().catch(() => null));
        if (!body.success) return fail(400, 'Invalid request');

        const opened = await openScreen(tenant, product, body.data.screen);
        if (!opened) return fail(404, 'Screen not found');
        const { workspace, screen } = opened;

        const instance = instanceFor(screen, await currentInstance(tenant, product));
        const elsewhere = redirectFor(screen, instance);
        if (elsewhere === null) return fail(409, 'Start from the first screen');
        if (elsewhere !== undefined)
            return fail(
                409,
                instance?.finalScreen
                    ? 'This work is finished and can no longer be changed.'
                    : 'Complete the earlier screen first. Reload the page.',
            );
        // Another tab may have changed or replaced the work: never act on data the user has not seen.
        if (screen.needsInstance && instance?.updatedAt !== body.data.savedAt)
            return fail(409, 'This data was changed elsewhere. Reload and try again.');

        const context = contextOf(workspace.scope);
        const before = instance?.data ?? {};
        const { values, results } = acceptValues(
            screen,
            body.data.data,
            { data: before, results: instance?.results ?? {} },
            context,
        );
        const input = { ...values, ...context };
        const action = screen.actions.find((a) => a.id === body.data.action);
        if (
            !action ||
            action.kind !== 'submit' ||
            !evaluate(action.visible, input, true) ||
            evaluate(action.disabled, input)
        )
            return fail(404, 'Action not available');

        const options = await chosenOptions(screen, input, { tenant, product }, action.validate);
        if (action.validate) {
            const result = validateScreen(screen, values, context, action.id, options);
            if (!isValid(result)) return refuse(result);
        }

        const data = dataToSave(screen, values, before, context, options);
        for (const id of Object.keys(data)) delete results[id];
        const { values: returned } = action.operation
            ? await backend.operation(action.operation, { tenant, product, data: { ...data, ...results } })
            : { values: {} };
        // A returned value that fills an input is data the user may change; anything else is a result.
        for (const [id, value] of Object.entries(returned)) {
            const node = screen.nodes.get(id);
            if (id in data || (node && isInput(node))) data[id] = value;
            else results[id] = value;
        }

        const history = pathTo(screen.id, instance);
        let next = decideNext(action, { ...data, ...results, ...context });
        if (next === '@back') next = history.pop() ?? workspace.product?.home;
        else if (next && next !== screen.id) history.push(screen.id);

        // Finished work is locked, and leaving without any work leaves nothing to save.
        if (instance ? !instance.finalScreen : !action.fresh) {
            const reached = next ?? screen.id;
            const work = {
                data,
                results,
                screen: reached,
                history,
                finalScreen: action.final ? reached : null,
            };
            const saved = instance
                ? await backend.saveInstance(instance, work)
                : await backend.createInstance(tenant, product, work);
            await setCurrentInstance(tenant, product, saved.id);
        }
        if (action.fresh) await leaveCurrentInstance(tenant, product);

        return NextResponse.json<ActionAnswer>({ next: next ?? null, values: returned });
    });
