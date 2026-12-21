# config/

Business configuration. Read `AGENTS.md` (repo root) first. Editors get autocomplete from `schema/`.

```
roles.json                               roles → permissions
products/<product>.json                  id, name, home screen
tenants/<tenant>.json                    main tenants (brand, products)
tenants/<parent>/<sub-tenant>.json       sub-tenants (parent; inherit brand and products)
screens/<screen>/screen.json             the screen for everyone
screens/<screen>/overrides/<scope>.json  changes for one product / tenant / tenant.product / sub-tenant
```

Check everything with `pnpm check:config`; see what a scope gets with `pnpm explain <tenant> <product> [screen]`.
