# Architecture

## Layers

```
Browser ──► apps/web (Next.js, BFF) ──► backend (Spring Boot)
              │   uses
              ├── packages/ui        React rendering (browser)
              ├── packages/engine    pure rules / merge / validation (browser + server + tools)
              └── packages/config-reader reads config/ (server + tools)
```

| Layer         | May import         | Enforced by                        |
| ------------- | ------------------ | ---------------------------------- |
| engine        | zod only           | ESLint `no-restricted-imports`     |
| config-reader | engine, Node       | ESLint                             |
| ui            | engine, React, MUI | ESLint                             |
| apps/web      | everything above   | —                                  |
| config/       | nothing (data)     | `pnpm check:config` + JSON Schemas |

Tenant and product names may only appear in `config/`. `pnpm check:config` fails if code mentions one.

## Request flow

0. **Tenant level** `/<tenant>` (`/` redirects to `PORTAL_TENANT` or the first main tenant): the tenant's `home` screen (A100 product selection, `level: "tenant"`),
   whose `product-list` shows the products the tenant sells today (`config/offerings/`, in that
   order, with the tenant's own names). Choosing one opens `/<tenant>/<product>`.
1. **URL** `/<tenant>/<product>/<screen>` → the product page route.
2. **Workspace** (`engine/screen-resolver.ts#openWorkspace`): tenant chain
   (`delta → delta-20`), inherited brand, and the offering (own file or nearest parent's). Product not sold today → 404.
3. **Resolve** (`resolveScreen`): `screens/<id>/screen.json` with each `{ "use": … }` replaced by its
   shared section (`config/sections/`), then the overrides that exist for this
   scope, weakest first: `product → tenant → tenant.product → sub-tenant → sub-tenant.product`.
   `available` false → 404. The result is a tree of ids (`rootIds`, `childIds`) plus one map
   `nodes` from id to component (`engine/component-tree.ts`), so an override, an endpoint or the renderer finds
   any component directly by id. The JSON files stay nested.
4. **Instance**: saved data of the work in progress, read from the backend for every screen. An http-only
   cookie (one per tenant and product, `apps/web/src/server/current-work.ts`) says which instance; its id is
   never in a URL, request body or response. One browser has one work in progress per tenant and product.
   The work remembers the screen it has reached and the ones before it. A `needsInstance` screen opens
   only when it is one of those; otherwise the user is sent to the screen the work has reached.
5. **Render**: the page adds the progress bar from the screen's `flow` and sends the browser only what it
   draws (`toBrowserScreen`) and the saved values this screen uses (`selectSavedValues`). `ui/ScreenRenderer.tsx` draws the
   component tree through the registry; `ui/useScreenForm.ts` runs the form (steps 6 and 8). Rules (`visible`,
   `required`, `disabled`), computed `value`s and `default`s are evaluated as the user types.
6. **Change effects**: `set`, `clear`, or `call` a backend operation (e.g. address from postcode)
   through `POST /api/<t>/<p>/call`. Only operations the resolved screen declares can be called, and only
   while the server too finds the component in use and the effect's `when` true (else 409). `sends`
   names the inputs the operation gets (e.g. only the postcode). A new
   change replaces the effects still running for that component, and an answer never replaces a value
   that changed after it was asked for. An empty answer (unknown postcode) empties the fields it fills,
   except what the user typed on this visit. A failure is shown at the field.
7. **Lookups**: options of visible fields come with the page. When a parameter changes, `optionsFrom` loads them again through `GET /api/<t>/<p>/lookup`; tenant and product
   come from the URL, never from the browser's parameters. A value that is no longer a choice is removed (a disabled field keeps it);
   choices that cannot be loaded show "Try again".
8. **Action**: browser waits for running `call` effects, locks the form, validates, asks for confirmation if configured, posts to
   `POST /api/<t>/<p>/action`, once however often the button is clicked. The server refuses (409) when the work was saved elsewhere since the screen
   was opened (not on a screen without inputs that only leads on, such as home), then repeats everything: access → action visible/enabled →
   computed values → validation (chosen values against their lookups too) → backend operation → first
   matching `next` rule → save the visible values (hidden ones are dropped) and the results in one
   call, with optimistic lock. A `final` action
   finishes the work: its data is locked, and from then on only its next screen shows it.
9. Browser goes to the next screen (`@back` = previous one; `fresh` = start a new instance) or stays, and then shows
   the work as the server saved it, which comes with the answer (`work`), so the page is not loaded again. The browser's own Back reloads the saved data too.

There is no fixed list of steps anywhere. The order of screens is only what actions' `next` say.

### When something fails

| What                                                   | Limit | User sees                                            | Log                         |
| ------------------------------------------------------ | ----- | ---------------------------------------------------- | --------------------------- |
| one backend call (`server/backend-client.ts`)          | 10 s  | the reason, at the field or at the top of the screen | reason and correlation id   |
| lookup or `call` in the browser (`ui/portalClient.ts`) | 25 s  | "Try again", or a message at the field               | the backend call's own line |
| action in the browser                                  | 60 s  | asked to reload the page: it may have been saved     | the backend call's own line |
| rejected value (400, 422) or newer save (409)          |       | the backend's message                                | nothing: a normal answer    |
| config file invalid, unreadable or missing             |       | the error page; the portal never goes on without it  | the file and the reason     |

Only two things may be missing: a folder of `config/` with nothing in it, and an override file.

## Who owns which value

Browser and server use the same functions for this (`engine/screen-values.ts`).

| Kind     | Examples                                    | Decided by                                                                             |
| -------- | ------------------------------------------- | -------------------------------------------------------------------------------------- |
| context  | `$tenant`, `$tenants`, `$product`, `$today` | the server, on every request; nothing the browser sends can replace it                 |
| data     | what users entered                          | the browser, but only for the inputs of the screen it sends, cleaned to their type     |
| computed | inputs with `value` (age)                   | always calculated, in dependency order; the browser's value is ignored                 |
| labels   | `<id>Label` of `keepLabel` fields           | the server, from the chosen option; a value that is not an option is refused           |
| results  | premium, illustration number                | the backend operation; saved apart from data, dropped when a changed field clears them |

- What an input's state means is decided in one place, `applyInputStates`, for the browser and the server: hidden =
  empty and not saved, also when computed, with its kept label; disabled = keeps its saved or default value, unless an effect fills it (`set`, or
  a `call` that names it in `fills`); computed = always calculated. A shown value is a saved value.
  `applyInputStatesWithLabels` does the same with the kept labels, which can decide other fields.
- Values from the browser and from operations must have the input's real type; nothing is converted.
- A field that changes the outcome of an operation must `clear` that result in its `on.change`. The
  server applies the same `clear`, so a result is never saved next to inputs it was not calculated from.
- Values returned by a `call` effect fill inputs of the screen. Other values it returns are not saved;
  use an action's `operation` for a result.
- `$today` is the business date in `PORTAL_TIME_ZONE` (default Asia/Tokyo; set the same for the
  backend), so age and sale dates are the same in the browser, the portal and the backend.

## Configuration model

- **Screen**: components (tree), actions, cross-field validations, availability.
- **Offering** (`config/offerings/<tenant>.json`): products a tenant sells, in order, with its own
  names and optional `from`/`until` sale dates. A sub-tenant without a file uses its parent's.
- **Menu** (`config/menu.json`): entries `{screen, label, order, fresh, when}`; `fresh` starts new work; `when` can read
  the context. `check:config` fails when an entry shows where its screen does not open.
- **Component**: `type` from the catalogue (`docs/catalogue.md`), plus rules, expressions, effects.
- **Which file decides**: `pnpm explain … <screen> [component]` follows the same steps as `resolveScreen` and
  names the file of every part (`tools/trace-screen.ts`); `check:config` uses it to name the file of a mistake.
- **Rule** (one format everywhere): `{ "var": "age", "gte": 18, "lte": 75 }`, `all` / `any` / `not`.
  `var` reads data or context: `$tenant`, `$tenants`, `$product`, `$today`.
- **Expression**: `{ "ageFrom": { "var": "birthDate" } }`, `add`, `sub`, `mul`, `div`, `round`, `concat`, `if`.
- **Shared section** (`config/sections/<id>.json`): one section used by many screens with
  `{ "use": "<id>" }`; keys next to `use` (label, icon, area, visible…) replace the section's own.
  Overrides apply after, so a tenant override still reaches components inside a shared section.
- **Flow** (`config/flows/<id>.json`): step labels and the screens of each step. A screen with
  `"flow": "<id>"` gets the progress bar. It only labels progress; actions' `next` still decide the next screen.
- **Override**: `patch` (id → properties, checked like the screen file; a list is replaced as a whole; `null` removes a property),
  `add` (`into`, `after`; may `use` shared sections), `remove`, `actions`, `validations` (added to the screen's).
  Unknown ids fail the check, so a renamed component never silently breaks a tenant.

## Look and feel

All styling is in one place, `packages/ui/src/TenantThemeProvider.tsx` (`createTenantTheme`): colours, font and
text styles, radius, and MUI component overrides (cards, accordions, buttons, fields). Components
use plain MUI parts (Card, CardHeader, Accordion, Stepper, icons) and carry almost no styles, so a
new screen looks right with config only:

- Portal banner top and bottom (`PORTAL_NAME`), tenant header (brand · product, change
  product) and the menu from `menu.json`.
- `layout: "focused"` screens (a task such as the illustration) get a slim header without the menu.
- Screen header: large `title`, `subtitle`, business `code`, progress steps from the screen's `flow`.
- Sections: icon, collapsible, `variant: "highlight"` and `area: "aside"` for a right-hand column;
  `stat` shows a key figure. Buttons sit in an action bar under the form.

## Backend

| Endpoint                         | Purpose                                                    |
| -------------------------------- | ---------------------------------------------------------- |
| `POST/GET/PUT /api/v1/instances` | work in progress; `version` gives optimistic locking (409) |
| `POST /api/v1/operations/{name}` | named business logic, one bean each; same `key` = repeated |
| `GET /api/v1/lookups/{name}`     | option lists: one Spring bean per lookup                   |

Requests and answers between browser and portal are typed in `engine/api-contracts.ts`; backend answers
are checked in `apps/web/src/server/backend-client.ts`.

Every call carries `X-Api-Key` (BFF only, browsers never call the backend) and `X-Correlation-Id`
(in every log line). Errors are RFC 9457 problem+json. A 400 from an operation is shown on the
screen like a validation message.

## Performance without caching

Caching is deliberately not used (decision 0002). Instead:

- Each request reads only the files it needs, each once: the tenant's chain (one file per level),
  its offering files, the opened product (all it sells only on product selection), then the screen: one
  `screen.json`, one directory listing and only the override files that exist for the scope. Only pages
  read the flow, and only pages with a menu read `menu.json`. The lists of all tenants/products are read
  only by `/` and the tools.
- A sub-tenant is looked up in each main tenant's folder, so the sub-tenants are never listed: the cost
  does not grow with their number.
- A lookup is asked once per request for the same parameters.
- Validation and rules are pure functions over small trees; they take microseconds. Reading and resolving a screen takes 1 to 2 ms.
- The menu is one file (`menu.json`); no screen is read or resolved to build it, so it costs the
  same at 5 or 500 screens.
- In the browser, typing re-draws only the components that read the changed field (their rules,
  expressions and `{{texts}}` are scanned once per screen with `referencedFields`), not the whole form. A running
  `call` re-draws only its own component, and a finished action re-draws each component once.
- The browser bundle contains the engine and the registry only, not any configuration.
- If config moves to a database, `ConfigSource` is the only thing that changes.

### Measured

Before = 241fdbe, after = the change that added this section. Production build, local backend, median values.
"Redraws" = how often a configured component is drawn again; "slow device" = 169 components, CPU 4x slower.

| Case                                        | Before             | After             |
| ------------------------------------------- | ------------------ | ----------------- |
| Calculate, 19 components                    | 76 redraws, 141 ms | 19 redraws, 80 ms |
| Calculate, slow device                      | 676, 1,900 ms      | 169, 1,001 ms     |
| Postcode `call`, 19 components              | 38 redraws, 43 ms  | 2 redraws, 30 ms  |
| Postcode `call`, slow device                | 338, 797 ms        | 2, 174 ms         |
| First load of registration                  | 38 draws           | 25 draws          |
| Calculate: browser requests / backend calls | 2 / 8              | 1 / 5             |
| Postcode `call`: request size               | 357 B              | 121 B             |
| Workspace, sub-tenant                       | 0.99 ms            | 0.67 ms           |
| Workspace, 332 sub-tenants                  | 1.93 ms            | 0.67 ms           |
| Workspace, 22 products offered              | 2.46 ms            | 0.66 ms           |

Unchanged: a full page takes about 35 ms on the server, of which configuration is about 2 ms; browser
JavaScript is 252 KB compressed; the registration page is 16 KB compressed.

## Scale

- 50 screens: one folder each, owned via CODEOWNERS; adding one needs no code. Start from a
  similar screen (`pnpm new:screen <id> "<Title>" --from <screen>`), `use` shared sections for repeated parts, and add the screen to its flow.
- `pnpm check:config` with 50 screens, 10 products and 36 tenants (17,578 views): 12 s when every view read its
  own files, about 2 s now that each file is read once per run. A page or endpoint reads only its own files, so
  its time does not change with the number of screens, products and tenants. Set `PORTAL_TENANT` in
  production: without it, `/` reads every tenant file to find the first main tenant.
- 36+ tenants: one file each; sub-tenants inherit, so a branch file is usually 3 lines.
- Products: one file each; product differences are override files next to the screen.
- New component type, rule operator, backend operation or lookup: one entry in one place (AGENTS.md).

## Decisions

See [adr/](adr/).
