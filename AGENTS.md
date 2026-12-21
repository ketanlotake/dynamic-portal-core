# AGENTS.md — how to work on this repository (for AI agents and people)

This app is **configuration first**. Business behaviour lives in JSON under `config/`, requirements
live in `requirements/stories/`, and the TypeScript in `src/` is a small generic engine. Most work
is: read a story → change JSON → run checks. Changing `src/` is the exception.

## Know the app in 5 minutes

Read in this order:

1. `README.md` — request flow, rule format, override format.
2. `docs/catalogue.md` — every component type and property you may use (generated).
3. `requirements/traceability.md` — every story and which config builds it (generated).
4. `config/tenants.json`, `config/products.json`, `config/roles.json`.
5. `pnpm explain <tenant> <product>` — every screen, its overrides and where each action goes,
   as that tenant and product see it. Add a screen id for the final resolved JSON.

## Vocabulary

| Term | Meaning | Where |
| --- | --- | --- |
| tenant | a company using the portal; `parent` makes a sub-tenant that inherits brand and products | `config/tenants.json` |
| product | something sold (life, health…); has a home screen | `config/products.json` |
| role | a set of permissions | `config/roles.json` |
| screen | one page: components, actions, rules | `config/screens/<id>.json` |
| override | change of a screen for one scope; file name = scope | `config/overrides/<screen>/<scope>.json` |
| scope order | common → product → tenant → tenant.product → sub-tenant → sub-tenant.product (later wins) | `src/core/scope.ts` |
| rule | `{ "var": "age", "gte": 60 }`, combined with `all` / `any` / `not` | `src/core/rules.ts` |
| action | a button: optional `validate`, optional `handler`, then `next` rules | screen `actions` |
| handler | named server function an action runs | `src/server/handlers.ts` |
| instance | the data of one application in progress, kept on the server | `src/server/store.ts` |
| story | a requirement `US-xxx` | `requirements/stories/` |

There are **no fixed steps**. The order of screens is only what each action's `next` says.
`"to": "@back"` returns to the previous screen of the instance.

## Implementing a story (the normal job)

1. Read the story. Its **Applies to** line picks the file (see `requirements/README.md`).
2. Prefer, in this order: change an existing screen or override → add an override → add a screen →
   add a component type or handler in `src/` (only when the catalogue cannot express it).
3. Put `"stories": ["US-xxx"]` on every screen, component, action or override you add or change for it,
   and a one-line `"description"` on new screens and overrides.
4. Run `pnpm verify` (generate → check:config → trace → typecheck). It must pass.
5. Run `pnpm explain <tenant> <product> <screen>` for each scope the story names and compare the
   output with every acceptance criterion.
6. Set the story's `status: done` and summarise: files changed, criteria met, anything unclear.

The skill `.claude/skills/implement-story/SKILL.md` has the same steps for Claude Code.

## Rules

- **Never** put tenant or product names in `src/`. If code needs to know one, it belongs in config.
- **Never** hard-code screen order in code. Use `next` rules.
- Keep stories generic in their *Story* and *Acceptance criteria*; names of tenants and products go
  only in **Applies to** and in concrete examples.
- Component ids are unique in a resolved screen; an input's id is also its data key.
- Overrides use `patch` / `add` / `remove` / `actions` by id; an unknown id fails the check on purpose.
- Generated files (`schema/`, `docs/catalogue.md`, `requirements/traceability.md`) are never edited by hand.
- Paths in tools use `path.join` / `/` so Windows (Git Bash) and Linux behave the same.
- No tests are added at this stage (owner's decision).

## Changing the engine (`src/`)

| Need | Change |
| --- | --- |
| new component type | `src/core/catalogue.ts` (spec) + `src/ui/registry.tsx` (renderer) + `src/core/fields.ts` if it holds a value; then `pnpm generate` |
| new server logic | one function in `src/server/handlers.ts`, named by an action's `handler` |
| new rule operator | `src/core/schema.ts` (Condition) + `src/core/rules.ts` |
| config from a DB | implement `ConfigSource` (`src/core/source.ts`) and use it in `src/server/workspace.ts` |
| persistent data | implement `InstanceStore` (`src/server/store.ts`) |
| real sign-in | replace `src/server/session.ts` and the start page |

`src/core/` is pure and runs in browser, server and scripts. `src/server/` is server-only.
`src/ui/` draws. `src/app/` has exactly one page route and one action endpoint.

## Commands

| Command | Does |
| --- | --- |
| `pnpm dev` | run on http://localhost:3000 |
| `pnpm verify` | everything below except build, in order |
| `pnpm generate` | JSON Schemas in `schema/` and `docs/catalogue.md` |
| `pnpm check:config` | validates all config and stories, resolves every screen for every tenant × product × role |
| `pnpm trace` | writes `requirements/traceability.md` |
| `pnpm explain <tenant> <product> [screen]` | shows what that tenant and product get |
| `pnpm typecheck` / `pnpm build` | TypeScript / production build |

## Git

Branches: `<type>/<scope>/<task>` (e.g. `feature/config/us-008-address`). One PR per story or
coherent change; run `pnpm verify` before pushing.
