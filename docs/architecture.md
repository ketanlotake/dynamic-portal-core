# Architecture

## Layers

```
Browser ──► apps/web (Next.js, BFF) ──► backend (Spring Boot)
              │   uses
              ├── packages/ui        React rendering (browser)
              ├── packages/engine    pure rules / merge / validation (browser + server + tools)
              └── packages/config-fs reads config/ (server + tools)
```

| Layer     | May import         | Enforced by                        |
| --------- | ------------------ | ---------------------------------- |
| engine    | zod only           | ESLint `no-restricted-imports`     |
| config-fs | engine, Node       | ESLint                             |
| ui        | engine, React, MUI | ESLint                             |
| apps/web  | everything above   | —                                  |
| config/   | nothing (data)     | `pnpm check:config` + JSON Schemas |

Tenant and product names may only appear in `config/`. `pnpm check:config` fails if code mentions one.

## Request flow

0. **Tenant level** `/<tenant>`: the tenant's `home` screen (A100 product selection, `level: "tenant"`),
   whose `product-list` shows only the products the tenant offers. Choosing one opens `/<tenant>/<product>`.
1. **URL** `/<tenant>/<product>/<screen>?i=<instance>` → the product page route.
2. **Workspace** (`engine/resolve.ts#openWorkspace`): role from the session, tenant chain
   (`delta → delta-20`), inherited brand and products. Product not offered → 404.
3. **Resolve** (`resolveScreen`): `screens/<id>/screen.json`, then the overrides that exist for this
   scope, weakest first: `product → tenant → tenant.product → sub-tenant → sub-tenant.product`.
   `available` false → 404. Role without `permission` → 403.
4. **Instance**: saved data of the work in progress, from the backend.
5. **Render** (`ui/ScreenRenderer`): the component tree through the registry. Rules (`visible`,
   `required`, `disabled`), computed `value`s and `default`s are evaluated as the user types.
6. **Change effects**: `set`, `clear`, or `call` a backend operation (e.g. address from postcode)
   through `POST /api/<t>/<p>/call`. Only operations the resolved screen declares can be called.
7. **Lookups**: `optionsFrom` loads options through `GET /api/<t>/<p>/lookup`; tenant and product
   come from the URL, never from the browser's parameters.
8. **Action**: browser validates, asks for confirmation if configured, posts to
   `POST /api/<t>/<p>/action`. The server repeats everything: access → action visible/enabled →
   computed values → validation → save visible values (hidden ones are dropped) → backend operation
   → first matching `next` rule → save with optimistic lock.
9. Browser goes to the next screen (`@back` = previous one; `fresh` = start a new instance) or stays.

There is no fixed list of steps anywhere. The order of screens is only what actions' `next` say.

## Configuration model

- **Screen**: components (tree), actions, cross-field validations, permission, availability, menu.
- **Component**: `type` from the catalogue (`docs/catalogue.md`), plus rules, expressions, effects.
- **Rule** (one format everywhere): `{ "var": "age", "gte": 18, "lte": 75 }`, `all` / `any` / `not`.
  `var` reads data or context: `$tenant`, `$tenants`, `$product`, `$role`.
- **Expression**: `{ "ageFrom": { "var": "birthDate" } }`, `add`, `sub`, `mul`, `div`, `round`, `concat`, `if`.
- **Override**: `patch` (id → properties), `add` (`into`, `after`), `remove`, `actions`, `validations`.
  Unknown ids fail the check, so a renamed component never silently breaks a tenant.

## Backend

| Endpoint                         | Purpose                                                    |
| -------------------------------- | ---------------------------------------------------------- |
| `POST/GET/PUT /api/v1/instances` | work in progress; `version` gives optimistic locking (409) |
| `POST /api/v1/operations/{name}` | named business logic: one Spring bean per operation        |
| `GET /api/v1/lookups/{name}`     | option lists: one Spring bean per lookup                   |

Every call carries `X-Api-Key` (BFF only, browsers never call the backend) and `X-Correlation-Id`
(in every log line). Errors are RFC 9457 problem+json. A 400 from an operation is shown on the
screen like a validation message.

## Performance without caching

Caching is deliberately not used (decision 0002). Instead:

- A screen request reads only its own files: one `screen.json`, one directory listing, and only the
  override files that exist for the scope, all in parallel.
- Validation and rules are pure functions over small trees; resolving a screen takes well under a millisecond.
- The menu reads all screens in parallel; at 50 screens this is 50 small JSON reads.
- The browser bundle contains the engine and the registry only, not any configuration.
- If config moves to a database, `ConfigSource` is the only thing that changes.

## Scale

- 50 screens: one folder each, owned via CODEOWNERS; adding one needs no code.
- 36+ tenants: one file each; sub-tenants inherit, so a branch file is usually 3 lines.
- Products: one file each; product differences are override files next to the screen.
- New component type, rule operator, backend operation or lookup: one entry in one place (AGENTS.md).

## Decisions

See [adr/](adr/).
