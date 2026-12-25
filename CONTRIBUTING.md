# Contributing

## Teams and ownership

| Area                               | Owner (see `.github/CODEOWNERS`) | Typical change               |
| ---------------------------------- | -------------------------------- | ---------------------------- |
| `config/screens/<screen>/`         | feature team of that screen      | components, rules, overrides |
| `config/sections/`, `flows/`       | platform team                    | parts shared by many screens |
| `config/tenants/`                  | tenant onboarding                | new tenant, branding         |
| `config/products/`, `menu.json`    | product owners                   | products, menu               |
| `packages/`, `apps/web/`, `tools/` | platform team                    | new capability for everyone  |
| `backend/`                         | backend team                     | operations, lookups, storage |

A screen folder holds the screen and all its overrides, so a feature team rarely conflicts with another.

## Workflow

1. Branch from `main`: `<type>/<area>/<short-task>`, type ∈ feature, fix, refactor, chore, docs.
   Example: `feature/illustration/delta-rider`.
2. Prefer config: change an override → add an override → add a screen → only then code.
3. `pnpm check` must pass (`pnpm format` fixes the format). Backend changes: `mvn -f backend/pom.xml verify`.
4. Use `pnpm explain <tenant> <product> <screen>` and paste the relevant part in the PR when an
   override is involved.
5. One coherent change per PR; squash merge.

## Rules

- No tenant or product names in code (enforced).
- No screen order in code: use `next` rules.
- Layers are enforced by ESLint; do not disable the rule, ask the platform team.
- Generated files (`schema/`, `docs/catalogue.md`) change only through `pnpm generate` (CI checks).
- Paths in tools use `path.join`; commit with LF line endings (`.gitattributes`).
