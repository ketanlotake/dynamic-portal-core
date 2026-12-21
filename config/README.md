# config/

Business configuration. Read `AGENTS.md` (repo root) first. Editors get autocomplete from `schema/`.

```
roles.json                               roles → permissions
menu.json                                menu entries: screen, label, order, group, when
products/<product>.json                  id, name, home screen
tenants/<tenant>.json                    main tenants (brand, home screen)
tenants/<main>/<sub-tenant>.json         sub-tenants (parent; inherit brand and home)
offerings/<tenant>.json                  products a tenant sells: order, local name/description,
                                         sale dates from/until; sub-tenants use the nearest parent's
screens/<screen>/screen.json             the screen for everyone
screens/<screen>/overrides/<scope>.json  changes for one product / tenant / tenant.product / sub-tenant
```

Check everything with `pnpm check:config`; see what a scope gets with `pnpm explain <tenant> <product> [screen]`.
