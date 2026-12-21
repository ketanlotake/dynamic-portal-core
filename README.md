# Dynamic Portal Core

A small, fully dynamic, multi-tenant and multi-product portal. Screens, tenants, products, roles,
rules and next-screen decisions are **JSON data**. The code only knows how to read, merge, check
and draw that data, so adding a screen, tenant, sub-tenant or product needs no code change.

It is built so an **AI agent can understand and change it**: requirements, config and app form one
traceable chain (see [AGENTS.md](AGENTS.md) and [requirements/](requirements/README.md)).

Stack: Next.js 16 (App Router) · React 19 · MUI 7 · react-hook-form · zod 4.

## Run

```bash
pnpm install
pnpm verify         # generate schemas/catalogue → check config → trace stories → typecheck
pnpm dev            # http://localhost:3000
pnpm explain beta-01 life            # what tenant beta-01 sees for life: screens, overrides, flow
pnpm explain beta-01 life applicant  # final JSON of one screen after all overrides
```

Pick a tenant + product + role on the start page. Works the same on Windows, macOS and Linux.

## Folders

```
AGENTS.md                    ← start here (people and AI agents)
requirements/                ← stories (US-xxx), template, generated traceability
config/                      ← all business configuration (JSON)
  tenants.json               tenants + sub-tenants (parent), brand, products
  products.json              products and their home screen
  roles.json                 roles → permissions
  screens/<screen>.json      one file per screen: components, actions, rules
  overrides/<screen>/<scope>.json   changes for one scope (file name = scope)
src/core/                    pure logic, same in browser and server
  schema.ts                  shapes of every JSON file
  rules.ts                   the one rule format
  scope.ts                   tenant chain, brand inheritance, override order
  merge.ts                   applies an override (patch / add / remove / actions)
  resolve.ts                 workspace, resolved screen, menu, next screen
  fields.ts                  input types and validation
  source.ts                  ConfigSource interface (files today, DB later)
src/server/                  server-only: file source, instance store, session, handlers
src/ui/                      component registry, generic renderer, shell, theme
src/app/                     one page route + one action endpoint
  catalogue.ts               every component type and property (data)
scripts/                     check-config, explain, trace, generate
schema/                      generated JSON Schemas (VS Code autocomplete)
docs/catalogue.md            generated component catalogue
.claude/skills/              AI skills: write-story, implement-story
```

## Flow of one request

1. **URL** `/<tenant>/<product>/<screen>?i=<instance>` → the only page route.
2. **Workspace**: role from the session + tenant chain (e.g. `beta → beta-01`) + product.
   Unknown tenant, product not offered by the tenant, or unknown role → 404.
3. **Resolve screen**: `screens/<screen>.json`, then overrides weakest first:
   `<product>` → `<tenant>` → `<tenant>.<product>` → `<sub-tenant>` → `<sub-tenant>.<product>`.
   `available` rule false → 404. Role lacks `permission` → 403.
4. **Instance**: saved data of the application in progress (server side), if `?i=` is given.
5. **Render**: `ScreenRenderer` draws the tree through the component registry. `visible`,
   `required`, `disabled` rules re-evaluate as the user types.
6. **Action** (button): browser validates, then posts to `/api/<tenant>/<product>/action`.
7. **Server** repeats every check: access → validate visible fields → save visible values →
   run the named `handler` (if any) → pick the first `next` entry whose `when` matches.
8. Browser goes to the returned screen (`@back` = previous screen of this instance), or stays
   and reloads when there is no next.

No step list exists anywhere: the order of screens is only what the actions' `next` rules say.

## Rules (one format everywhere)

```json
{ "var": "age", "gte": 60 }
{ "var": "$product", "in": ["life"] }
{ "all": [ { "var": "employed", "eq": true }, { "not": { "var": "$tenant", "eq": "beta" } } ] }
```

`var` reads a form value, saved data, or context: `$tenant`, `$tenants` (chain), `$product`, `$role`.
Operators: `eq ne gt gte lt lte in has filled`, combined with `all`, `any`, `not`. `true`/`false` also work.

Used by: component `visible` / `required` / `disabled`, action `visible`, action `next[].when`,
screen `available`.

## Overrides

File name = scope. Keys: `title`, `permission`, `available`, `menu` (`null` hides),
`patch` (id → properties), `add` (`into`, `after`, `component`), `remove` (ids),
`actions` (id → changes, `remove: true`, or a new action). Unknown ids fail loudly.

## How to add…

- **Tenant / sub-tenant**: a row in `tenants.json` (`parent` for a sub-tenant; brand and products inherit).
- **Product**: a row in `products.json`, then add it to tenants' `products`. Product-specific parts of
  a screen go in `overrides/<screen>/<product>.json`.
- **Screen**: `config/screens/<id>.json`, and point an action's `next` at it.
- **Component type**: one entry in `src/core/catalogue.ts`, one renderer in `src/ui/registry.tsx`
  (+ one validator in `src/core/fields.ts` if it holds a value); TypeScript enforces all three. Then `pnpm generate`.
- **Server logic**: one function in `src/server/handlers.ts`, named by an action's `handler`.

Run `pnpm verify` after any change.

## Planned next (not built yet)

Text keys and EN/JA messages · design tokens · Save & Exit / resume · child processes ·
accessibility pass · Storybook from the registry · persistent instance store · real sign-in.
