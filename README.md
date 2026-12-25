# Dynamic Portal

A configuration-first, multi-tenant, multi-product insurance portal with a Spring Boot backend.
Screens, components, behaviour, navigation, tenants, sub-tenants and products are **JSON in
`config/`**. The code is a small generic engine that reads, merges, checks and draws that JSON.

- **Multi-tenant**: 4 main tenants; `delta` has 32 branch sub-tenants that inherit everything and override only what differs.
- **Multi-product**: life and health; product-specific parts of a screen live in an override file.
- **Dynamic**: show/hide, required, disabled, computed values, change effects, backend lookups,
  cross-field validations, confirm dialogs, and next-screen rules, all in JSON.
- **No caching**: config is read fresh on every request (only the files that request needs).
- **Built for 50 developers and AI**: one folder per screen, CODEOWNERS, lint-enforced layers,
  `pnpm check:config` validating all 312 tenant × product views, generators, JSON Schemas,
  and [AGENTS.md](AGENTS.md) for AI agents.

## Run

Needs Node 22+, pnpm 10, Java 21, Maven 3.9. Works on Windows (Git Bash), macOS and Linux.

```bash
pnpm install
pnpm backend                 # terminal 1: Spring Boot on http://localhost:8080
pnpm dev                     # terminal 2: portal on http://localhost:3000
```

Open http://localhost:3000. It goes straight to **A100 Select a product** of the first main tenant (or
`PORTAL_TENANT`); pick a product, then **New illustration**. Another tenant: open `/<tenant>`.
There is no sign-in and there are no roles: anyone who can reach the portal can use every screen.

| Command                                                | Does                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `pnpm check`                                           | config check + format + lint + types (CI runs this)                                         |
| `pnpm check:config`                                    | validates all config, resolves every screen for every tenant × product                      |
| `pnpm explain <tenant> <product> [screen] [component]` | what that tenant/product sees, which file sets it and why it is shown, required or disabled |
| `pnpm new:screen` / `new:tenant` / `new:product`       | generators                                                                                  |
| `pnpm generate`                                        | JSON Schemas (`schema/`) and the component catalogue (`docs/catalogue.md`)                  |
| `pnpm build`                                           | check + production build                                                                    |

## Layout

```
config/                         business configuration (JSON) — most changes happen here
  menu.json, products/<product>.json, offerings/<tenant>.json
  tenants/<tenant>.json, tenants/delta/<sub-tenant>.json
  sections/<section>.json, flows/<flow>.json     parts and progress steps shared by screens
  screens/<screen>/screen.json
  screens/<screen>/overrides/<scope>.json      scope = product | tenant | tenant.product | sub-tenant[.product]
packages/
  engine/         pure TS: schema, rules, expressions, overrides, resolution, validation (no UI, no Node)
  ui/             React: component registry, generic screen renderer, page layout, theme
  config-reader/  reads config/ from disk (Node)
apps/web/       Next.js host: two pages (tenant home, screen), action / call / lookup endpoints, backend client
backend/        Spring Boot: instances, operations, lookups
tools/          check-config, explain, generate, generators
schema/, docs/catalogue.md     generated
docs/           business, functional, technical and output documents (start at docs/README.md)
```

## Screens built

**A100 Select a product** (tenant level, lists the products that tenant sells, from `config/offerings/`) →
**A101 Home** → **Illustration** (life and health): **A102 Registration** → **A103 Confirmation** →
**A104 Completion**. The header shows only the selected product, with _Change product_ back to A100.

- Registration: insured person (age computed from date of birth, 18–75 check), occupation from a
  backend lookup, postcode that fills the address from the backend, product plan
  (life: sum assured, term, payment frequency, rider; health: plan from the backend, hospital days,
  dental for Plus/Premium), **Calculate premium** (backend), **Clear** with confirmation,
  **Next** blocked until a premium is calculated.
- Confirmation: summary per product, required confirmation tick, **Create illustration** with a
  confirmation dialog → backend issues the illustration number.
- Completion: number, premium, validity; start a new illustration or go home.

Tenant examples: beta asks for an agent code; gamma has no gender question and a Lite health plan;
delta sells 10/20-year life terms only; branch delta-20 has no dental; delta-12 has its own colour;
delta-31 sells life only.

See [docs/README.md](docs/README.md) for all documents, from business scenarios to each screen,
[docs/architecture.md](docs/architecture.md) for the request flow and design, and
[CONTRIBUTING.md](CONTRIBUTING.md) for how teams work in this repository.
