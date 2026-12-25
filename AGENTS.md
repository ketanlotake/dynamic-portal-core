# AGENTS.md — working on this repository (AI agents and people)

This portal is **configuration first**. Behaviour lives in JSON under `config/`; `packages/` and
`apps/web/` are a small generic engine. Most tasks are: change JSON → `pnpm check:config` →
`pnpm explain`. Changing code is the exception.

## Learn the app (in this order)

1. `README.md`, then `docs/architecture.md` (request flow, config model, backend). Business flows, rules, scenarios
   and what each screen does: `docs/README.md`.
2. `docs/catalogue.md` — every component type and property you may use (generated, authoritative).
3. `config/` — `menu.json`, `products/`, `tenants/`, `offerings/`, `screens/<id>/screen.json` and `overrides/`.
4. `pnpm explain <tenant> <product>` — screens, overrides applied and where each action goes.
   Add a screen id for its components and the file each comes from, and a component id for every
   property and why it is visible, required or disabled (`--data field=value,…` enters values; `--json`
   prints the final screen).

## Vocabulary

| Term        | Meaning                                                                                         | Where                                         |
| ----------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------- |
| tenant      | company using the portal; `parent` = sub-tenant inheriting brand and home                       | `config/tenants/**/<id>.json`                 |
| offering    | products a tenant sells: order, local name, `from`/`until`; sub-tenants inherit the parent's    | `config/offerings/<tenant>.json`              |
| product     | what is sold (life, health); has a home screen                                                  | `config/products/<id>.json`                   |
| screen      | components + actions + validations; `code` (e.g. A102) is the business screen number            | `config/screens/<id>/screen.json`             |
| level       | `product` (default, /<tenant>/<product>/<screen>) or `tenant` (/<tenant>, before a product)     | screen `level`                                |
| tenant home | tenant-level screen at /<tenant> (A100 product selection); inherited by sub-tenants             | tenant `home`                                 |
| section     | shared section used by many screens with `{ "use": "<id>" }`; keys next to `use` win            | `config/sections/<id>.json`                   |
| flow        | progress bar steps (labels → screens); a screen sets `flow`; does NOT decide next screen        | `config/flows/<id>.json`                      |
| override    | change for one scope; file name = scope                                                         | `config/screens/<id>/overrides/<scope>.json`  |
| scope order | common → product → tenant → tenant.product → sub-tenant → sub-tenant.product                    | later wins                                    |
| merging     | per property the later file wins; a patched list is replaced whole; `validations` are added     | `config/README.md`                            |
| rule        | `{ "var": "x", "gte": 1 }`, `all` / `any` / `not`; context `$tenant $tenants $product $today`   | everywhere                                    |
| expression  | computed value: `var add sub mul div round concat ageFrom if`                                   | `default`, `value`, `set.to`, lookup params   |
| effect      | on change: `set`, `clear`, `call` (backend operation; `sends` = only these inputs)              | component `on.change`                         |
| action      | button: `kind` submit/reset, `validate`, `confirm`, `operation`, `next`, `fresh`, `final`       | screen `actions`                              |
| operation   | named backend logic (Spring bean)                                                               | `backend/.../Operation` beans                 |
| lookup      | named backend option list (Spring bean)                                                         | `backend/.../Lookup` beans                    |
| results     | what an action's operation returned; kept apart from entered data, never taken from the browser | `docs/architecture.md` (Who owns which value) |
| instance    | data of one piece of work in progress (backend)                                                 | `/api/v1/instances`                           |

No fixed steps exist. Screen order = actions' `next` rules. `@back` = previous screen.

## Decide where a change goes

| The change applies to           | File                                                                                    |
| ------------------------------- | --------------------------------------------------------------------------------------- |
| everyone                        | `config/screens/<screen>/screen.json`                                                   |
| a part repeated on many screens | `config/sections/<id>.json`, then `{ "use": "<id>" }`                                   |
| one product                     | `overrides/<product>.json`                                                              |
| one tenant and its sub-tenants  | `overrides/<tenant>.json`                                                               |
| one tenant, one product         | `overrides/<tenant>.<product>.json`                                                     |
| one sub-tenant                  | `overrides/<sub-tenant>.json` or `<sub-tenant>.<product>.json`                          |
| which products a tenant sells   | `config/offerings/<tenant>.json` (own file for a sub-tenant)                            |
| the menu                        | `config/menu.json` (`when` rule; `fresh` starts new work)                               |
| a new tenant / product / screen | `pnpm new:tenant`, `pnpm new:product`, `pnpm new:screen` (`--from <screen>` copies one) |

Which file sets something now: `pnpm explain <tenant> <product> <screen> <component>`.

Prefer: edit an override → add an override → add a screen → code (only if config can't express it).

## Change code only for a new capability

| Need             | Change                                                                                                                                                                                               |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| component type   | `packages/engine/src/component-catalogue.ts` + `packages/ui/src/componentRegistry.tsx` (inputs: `InputFields.tsx` and a check in `input-validation.ts`); TypeScript forces all; then `pnpm generate` |
| property type    | `engine/src/component-catalogue.ts` (`PropertyType`) + `engine/src/schema/screen-schema.ts` (`propertyTypeSchemas`); then `pnpm generate`                                                            |
| rule operator    | `engine/src/schema/rule-schema.ts` (`ConditionSchema`) + `engine/src/rule-evaluator.ts`                                                                                                              |
| expression       | `engine/src/schema/rule-schema.ts` (`ExpressionSchema`) + `engine/src/expression-evaluator.ts`                                                                                                       |
| backend logic    | `@Bean("<name>") Operation`; screens refer to it by that name                                                                                                                                        |
| option list      | `@Bean("<name>") Lookup`; screens refer to it with `optionsFrom`                                                                                                                                     |
| config from a DB | implement `ConfigSource` (`engine/src/config-source.ts`)                                                                                                                                             |
| real sign-in     | check it in `openScreen` (`apps/web/src/server/screen-access.ts`), which every page and endpoint calls                                                                                               |

## Rules (enforced where possible)

- No tenant or product names in code (`check:config` fails).
- Layers: engine imports only zod; ui never imports Node or config-reader (ESLint fails).
- The portal calls the backend only through `apps/web/src/server/backend-client.ts`, the browser calls the portal only through
  `packages/ui/src/portalClient.ts`; both have a time limit. Never hide an error of a file or a call.
- No caching of config or resolved screens (owner's decision, ADR 0002).
- Values from the browser are only accepted through `acceptSubmittedValues` (`engine/src/screen-values.ts`).
- A field that affects an operation's result must `clear` that result in `on.change`; other fields must not.
- What hidden, disabled and computed inputs mean is decided only by `applyInputStates` (`engine/src/screen-values.ts`).
- Operation and lookup names must exist in `backend/`, and the fields that rules, texts and `clear` name must be an input
  of a screen the same tenant and product have, or a result named in `backend/` (`check:config` fails). So add the backend
  bean and its screen in the same pull request, and after a `remove` also patch what names the field, on every screen.
- An input id used on several screens is the same saved field, so it keeps the same kind of value (text, number, date,
  yes/no) for a tenant and product (`check:config` fails).
- An operation that must happen only once returns the same answer for the same `key` (`OperationRequest`).
- Unknown ids and properties in overrides fail on purpose; never silence them.
- A rule on a field needs a test: `{ "var": "x", "eq": true }`, not `{ "var": "x" }`.
- Generated files (`schema/`, `docs/catalogue.md`) are only changed by `pnpm generate`.
- Paths via `path.join`, LF endings; the team develops on Windows too.
- An improvement that adds more complexity than benefit is not made; write the reason in `docs/adr/0004-left-out.md`.
- Documents change with the behaviour (`docs/4-technical/engineering-governance.md`, Documents). `docs/1-…` to `docs/3-…`
  never name a screen, product or tenant; `docs/5-system-output` does.
- Names say what something is or does, in full words (`CONTRIBUTING.md`, Names).
- No tests are added at this stage (owner's decision).

## Before you finish

1. `pnpm check` (config + format + lint + types); `pnpm format` fixes the format. Catalogue or schema
   changed: `pnpm generate`. Backend: `mvn -f backend/pom.xml verify`.
2. `pnpm explain <tenant> <product> <screen>` (the files are in the output) for each affected scope; compare with the request.
3. Summarise: files changed, scopes affected, anything unclear.
