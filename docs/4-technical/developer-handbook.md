# Developer handbook

**Layer 4: technical.** How to make common changes. Which file to change is in the table "Decide where a change goes" in [AGENTS.md](../../AGENTS.md); the file format is in [config/README.md](../../config/README.md); every component and property is in the [catalogue](../catalogue.md).

## Start

1. Run the portal: [README](../../README.md#run).
2. Read the [worked examples](../5-system-output/examples.md) and try one.
3. See what one tenant and product get: `pnpm explain <tenant> <product> <screen>`.

## Recipes

### Change something for one tenant or product

1. Run `pnpm explain <tenant> <product> <screen> <component>`. It shows which file sets each property now.
2. Edit or create `config/screens/<screen>/overrides/<scope>.json`, where the file name is the scope.
3. Run `pnpm check:config`, then `explain` again.

A patched list (`options`, `items`, `on`) replaces the whole list. After `remove`, also change what names the field, on every screen.

### Add a field

1. Put it in the screen, in a shared section when several screens use it, or in an override.
2. If a result depends on it, add `"on": { "change": [{ "clear": ["<result>"] }] }`.
3. Show it on the review screen (a `summary` item). For a choice, set `keepLabel` and show `<id>Label`.
4. If the price uses it, read it in the product's pricing bean.

### Add a screen

1. `pnpm new:screen <id> "<Title>" --from <similar screen>`.
2. Let a button lead to it: `next` on the action of the screen before.
3. Add it to a step in `config/flows/`, and to `config/menu.json` if it belongs in the menu.
4. Set `needsInstance` when it uses data from earlier screens.
5. Add its page in [screens](../5-system-output/screens/README.md) and a row in [traceability](../5-system-output/traceability.md).

### Add a product

1. `pnpm new:product <id> "<Name>"` creates the product file. Add it to the offering of each tenant that sells it.
2. Add the product's fields and review rows as `overrides/<product>.json`.
3. Add one pricing bean (`ProductPricing`) in the backend.
4. Add its page in layer 5.

### Add a tenant or branch

1. `pnpm new:tenant <id> "<Name>"`. A main tenant needs `--products a,b`, which also writes its offering. A branch has `--parent <tenant>` and usually only a name.
2. A branch needs its own offering file only when it sells something else.
3. Add its differences as overrides, and a row in [tenants](../5-system-output/tenants/README.md).

### Add backend logic or an option list

Write one Spring bean, `@Bean("<name>") Operation` or `Lookup`, and name it in the screen. Both go in the same pull request, because `check:config` fails on an unknown name.

## When something looks wrong

| You see                           | Look at                                                                                     |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| Page not found                    | Does the tenant sell the product today? Is the screen `available`?                          |
| A field is missing                | `pnpm explain … <component>` shows its `visible` rule and which file removed it             |
| The premium disappears            | A field with `clear` changed; that is intended                                              |
| "This data was changed elsewhere" | The same work was saved in another tab                                                      |
| "Backend unavailable"             | Is the backend running? The portal log has a correlation id that is also in the backend log |
