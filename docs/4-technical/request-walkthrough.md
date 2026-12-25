# Request walkthrough

**Layer 4: technical.** One request from the click to the answer, with the functions it passes. The general flow is in [architecture](../architecture.md#request-flow). Example: **Calculate premium** on the [registration screen](../5-system-output/screens/A102.md).

## Open the screen

| Step | Where                                                                                                                               | Result                                                                        |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1    | `apps/web/src/app/[tenant]/[product]/[[...screen]]/page.tsx`                                                                        | Gets tenant, product and screen from the address                              |
| 2    | `openScreen` (`apps/web/src/server/screen-access.ts`) → `openWorkspace`, `resolveScreen` (`packages/engine/src/screen-resolver.ts`) | Tenant chain, offering, and the screen with its overrides; else 404           |
| 3    | `currentInstance`, `findRequiredScreen` (`apps/web/src/server/current-work.ts`)                                                     | The saved work behind the cookie; another screen when this one is not reached |
| 4    | `getInitialValues`, `applyInputStates` (`packages/engine/src/screen-values.ts`)                                                     | Saved values or defaults; hidden and calculated fields worked out             |
| 5    | `loadPageOptions` (`apps/web/src/server/lookup-options.ts`)                                                                         | Option lists of the visible fields                                            |
| 6    | `toBrowserScreen`, `selectSavedValues`                                                                                              | Only what this screen needs goes to the browser                               |
| 7    | `ScreenRenderer` and `useScreenForm` (`packages/ui/src/`)                                                                           | The form is drawn and runs                                                    |

## Click Calculate premium

| Step | Where                                                                                                                          | Input                                              | Result                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| 1    | `runAction` (`useScreenForm.ts`)                                                                                               | The button                                         | One action at a time; waits for a running address lookup                                                            |
| 2    | `validateScreen` (`packages/engine/src/input-validation.ts`)                                                                   | Current values                                     | Messages at the fields, and stop; or go on                                                                          |
| 3    | `POST /api/<tenant>/<product>/action`                                                                                          | Screen, action, `savedAt`, the screen's own inputs | The form is locked until the answer                                                                                 |
| 4    | `openScreen`, `currentInstance`                                                                                                | Address and cookie                                 | The same checks as for the page; 409 when the work changed elsewhere                                                |
| 5    | `acceptValuesWithOptions` → `acceptSubmittedValues`                                                                            | Sent and saved values                              | Only the screen's editable inputs are taken; age and labels are worked out again; a changed field drops the premium |
| 6    | `validateScreen`                                                                                                               | Accepted values and option lists                   | 422 with messages; or go on                                                                                         |
| 7    | `backendClient.runOperation` (`apps/web/src/server/backend-client.ts`) → `OperationController` → bean `illustration.calculate` | Data and `key`                                     | `{ premium }`, or a message shown on the screen                                                                     |
| 8    | `buildDataToSave`, `decideNextScreen`                                                                                          | Values, result                                     | What is saved, and the next screen (none here)                                                                      |
| 9    | `createInstance` or `saveInstance`                                                                                             | Data, results, screen, history                     | The backend refuses a save on an old version (409)                                                                  |
| 10   | `useScreenForm.ts`                                                                                                             | The saved work                                     | The premium is shown without loading the page again                                                                 |

**Create illustration** takes the same way. Its operation is `illustration.submit`, it asks for confirmation first, and because it is `final` the work is locked and the browser goes to the result.

## Type a postcode

`handleChange` → `runEffects` → `runCall` (`useScreenForm.ts`) → `POST …/call` → bean `address.lookup` → the address is filled in. Nothing is saved. A newer postcode replaces the running request, and a late answer never replaces what was typed after it.
