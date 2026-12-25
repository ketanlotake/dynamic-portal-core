# Contributing

## Teams and ownership

| Team          | Owns (see `.github/CODEOWNERS`)                                     | Typical change                               |
| ------------- | ------------------------------------------------------------------- | -------------------------------------------- |
| Platform team | the framework: `packages/`, `apps/web/`, `tools/`, backend core, CI | new capability for everyone                  |
| Developers    | `config/` and the backend operations and lookups of screens         | screens, rules, overrides, tenants, products |

A screen folder holds the screen and all its overrides, so developers rarely conflict with each other.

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
- Layers are enforced by ESLint, also for relative imports; import another package by its name. Do not disable the rule, ask the platform team.
- Generated files (`schema/`, `docs/catalogue.md`) change only through `pnpm generate` (CI checks).
- Paths in tools use `path.join`; commit with LF line endings (`.gitattributes`).

## Names

- Say what it is or does in full words: `listComponents`, not `walk`; `initialValues`, not `start`. No abbreviations.
- Functions start with a verb (`getInitialValues`, `buildMenu`), React hooks with `use`, yes/no values with `is`, `has` or `uses`.
- zod schemas end with `Schema`, answers of an endpoint with `Response`.
- Files are named after their main content: `kebab-case.ts`; React components `PascalCase.tsx`; other files in
  `packages/ui` `camelCase`. Never rename only upper or lower case: Windows does not see the difference.
- Names in `config/`, addresses, field ids and backend paths are contracts: changing one is a change of behaviour.
