## What and why

<!-- One or two sentences. Link the ticket. -->

## Type

- [ ] Config only (screens, overrides, tenants, products)
- [ ] Engine / UI / portal code
- [ ] Backend
- [ ] Tooling / CI / docs

## Scope affected

<!-- Which screens, tenants (incl. sub-tenants) and products. `pnpm explain <tenant> <product> <screen>` output helps reviewers. -->

## Checklist

- [ ] `pnpm check` passes (config, format, lint, types)
- [ ] Backend changed → `mvn -f backend/pom.xml verify` passes
- [ ] No tenant or product names in code (check:config enforces this)
- [ ] Engine / UI change → docs updated (`pnpm generate` if the catalogue or schema changed)
