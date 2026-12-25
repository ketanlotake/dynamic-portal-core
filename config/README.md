# config/

Business configuration. Read `AGENTS.md` (repo root) first. Editors get autocomplete from `schema/`.

```
menu.json                                menu entries: screen, label, order, fresh, when
products/<product>.json                  id, name, home screen
tenants/<tenant>.json                    main tenants (brand, home screen)
tenants/<main>/<sub-tenant>.json         sub-tenants (parent; inherit brand and home); the main tenant's
                                         own file may be in this folder too
offerings/<tenant>.json                  products a tenant sells: order, local name/description,
                                         sale dates from/until; sub-tenants use the nearest parent's
sections/<section>.json                  part shared by many screens, used with { "use": "<section>" }
flows/<flow>.json                        progress bar steps and their screens
screens/<screen>/screen.json             the screen for everyone
screens/<screen>/overrides/<scope>.json  changes for one product / tenant / tenant.product / sub-tenant
```

## How a screen is put together

1. `screen.json`, with every `{ "use": … }` replaced by its shared section. Keys next to `use` win.
2. The override files that exist for the scope, weakest first:
   product → tenant → tenant.product → sub-tenant → sub-tenant.product. The later file wins, per property.

Inside one override, `remove` runs first, then `add`, then `patch`:

| Key           | Effect                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------- |
| `patch`       | replaces single properties of a component; `null` removes one                                 |
| a list        | is replaced as a whole (`options`, `items`, `validations`, `on`): write every entry you keep  |
| `add`         | adds components (`into` a section, `after` a component)                                       |
| `remove`      | removes components with everything inside; also remove or patch what refers to them           |
| `actions`     | changes an action by id, adds a new one (needs a `label`), or removes it (`"remove": true`)   |
| `validations` | (top level) are **added** to the screen's cross-field checks; an override cannot remove those |

Example: one tenant asks for an agent code after the email, only for one product. Create
`screens/<screen>/overrides/<tenant>.<product>.json`:

```json
{
  "description": "Agents enter their code.",
  "add": [
    {
      "into": "contact",
      "after": "email",
      "component": { "id": "agentCode", "type": "text", "label": "Agent code", "required": true }
    }
  ]
}
```

## Check and understand

- `pnpm check:config`: each mistake once, with its file, component, property and the scopes that show it.
- `pnpm explain <tenant> <product> <screen>`: components, actions and checks with the file each comes from.
- `pnpm explain <tenant> <product> <screen> <component> --data field=value,…`: every property with its file and
  the files it replaces, and why the component is visible, required or disabled with those values.
