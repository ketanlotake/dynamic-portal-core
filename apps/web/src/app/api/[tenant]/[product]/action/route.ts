import { NextResponse } from 'next/server';
import {
    acceptValues,
    ActionRequestSchema,
    contextOf,
    dataToSave,
    decideNext,
    evaluate,
    forBrowser,
    isInput,
    isValid,
    savedFor,
    settle,
    settleLabels,
    startValues,
    unknownChoices,
    validateScreen,
    walk,
    type ActionAnswer,
    type ShownWork,
} from '@portal/engine';
import { openScreen } from '@/server/screen-access.ts';
import { backend } from '@/server/backend-client.ts';
import {
    currentInstance,
    instanceFor,
    leaveCurrentInstance,
    pathTo,
    redirectFor,
    setCurrentInstance,
} from '@/server/current-work.ts';
import { fail, guarded, refuse, returnedValues, type Params } from '@/server/api-responses.ts';
import { acceptWithOptions, chosenOptions, type Asked } from '@/server/lookup-options.ts';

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
        const action = screen.actions.find((a) => a.id === body.data.action);
        // Another tab may have changed or replaced the work: never act on data the user has not seen.
        // An action that only leads on (e.g. from home) uses none, so it always works.
        const usesWork =
            screen.needsInstance || !!action?.operation || !!action?.final || walk(screen).some(isInput);
        if (usesWork && instance?.updatedAt !== body.data.savedAt)
            return fail(409, 'This data was changed elsewhere. Reload and try again.');

        const context = contextOf(workspace.scope);
        const before = instance?.data ?? {};
        const saved = { data: before, results: instance?.results ?? {} };
        const sent = body.data.data;
        const place = { tenant, product };
        const asked: Asked = new Map();
        const accepted = await acceptWithOptions(
            screen,
            sent,
            saved,
            context,
            place,
            asked,
            !!action?.validate,
        );
        const { wrongType } = accepted;
        let { values, results, options } = accepted;
        if (wrongType.length)
            return refuse({ fields: Object.fromEntries(wrongType.map((id) => [id, 'Invalid value'])) });
        if (!action || action.kind !== 'submit') return fail(404, 'Action not available');

        const unknown = action.validate ? {} : unknownChoices(screen, values, before, context, options);
        if (Object.keys(unknown).length)
            ({ values, results } = acceptValues(screen, { ...sent, ...unknown }, saved, context, options));
        const input = { ...values, ...context };
        if (!evaluate(action.visible, input, true) || evaluate(action.disabled, input))
            return fail(404, 'Action not available');
        if (action.validate) {
            const result = validateScreen(screen, values, context, action.id, options);
            if (!isValid(result)) return refuse(result);
        }

        let data = dataToSave(screen, values, before, context, options);
        for (const id of Object.keys(data)) delete results[id];
        const { values: returned } = action.operation
            ? await backend.operation(action.operation, {
                  tenant,
                  product,
                  data: { ...data, ...results },
                  // The same for a repeated request on the same saved work, so the backend can tell.
                  key: instance && `${instance.id}:${instance.version}`,
              })
            : { values: {} };
        // A returned value that fills an input is data the user may change; anything else is a result.
        const { inputs, others } = returnedValues(screen, returned);
        if (Object.keys(inputs).length) {
            const start = startValues(screen, { ...data, ...inputs }, context);
            values = settle(screen, { ...values, ...inputs }, start, context).values;
            options = await chosenOptions(screen, { ...values, ...context }, place, asked, false);
            ({ values } = settleLabels(screen, values, start, context, data, options));
            data = dataToSave(screen, values, data, context, options);
        }
        for (const [id, value] of Object.entries(others)) (id in data ? data : results)[id] = value;

        const history = pathTo(screen.id, instance);
        let next = decideNext(action, { ...data, ...results, ...context });
        if (next === '@back') next = history.pop() ?? workspace.product?.home;
        else if (next && next !== screen.id) history.push(screen.id);

        let stored = instance;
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
            stored = instance
                ? await backend.saveInstance(instance, work)
                : await backend.createInstance(tenant, product, work);
            await setCurrentInstance(tenant, product, stored.id);
        }
        if (action.fresh) await leaveCurrentInstance(tenant, product);

        if (next && next !== screen.id) return NextResponse.json<ActionAnswer>({ next });
        // The screen stays open: it shows the work as it is saved now, without loading the page again.
        const kept = action.fresh ? undefined : instanceFor(screen, stored);
        const work: ShownWork | undefined = kept && {
            saved: savedFor(forBrowser(screen), kept),
            savedAt: kept.updatedAt,
        };
        return NextResponse.json<ActionAnswer>({
            next: null,
            ...(work ? { work } : { values: { ...others, ...inputs } }),
        });
    });
