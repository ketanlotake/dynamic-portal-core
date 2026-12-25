# Engineering governance

**Layer 4: technical.** What is checked, by whom and where. The rules are in [AGENTS.md](../../AGENTS.md); the way of working is in [CONTRIBUTING.md](../../CONTRIBUTING.md).

## Automatic checks

| Check                      | Finds                                                                                                                                                                         | Runs      |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `pnpm check:config`        | Wrong names, types and rules; screens that do not open; fields nobody has; a field id used for two kinds of value; tenant names in code. For every screen, tenant and product | local, CI |
| `pnpm format:check`        | Format, also of these documents                                                                                                                                               | local, CI |
| `pnpm lint`                | Imports against the layers, calls outside the two allowed files, React mistakes                                                                                               | local, CI |
| `pnpm typecheck`           | Types                                                                                                                                                                         | local, CI |
| `pnpm generate`            | Generated files that are not up to date                                                                                                                                       | CI        |
| Portal build, `mvn verify` | Code that does not build                                                                                                                                                      | CI        |

There are no automated tests (owner's decision). A change is compared by hand with the version before it; see [verification](../evidence/verification.md).

## Checked in review

- The change is in the smallest scope that fits, and is configuration when it can be.
- A field that affects a result clears it, and the review screen shows it.
- A rule that protects the business is also in the backend.
- An operation that must happen once uses `key`.
- The documents say what the code does now.

## Owners

| Team          | Owns                                                             |
| ------------- | ---------------------------------------------------------------- |
| Platform team | Engine, rendering, portal, tools, backend core, CI and documents |
| Developers    | `config/` and the backend logic of screens                       |

GitHub names are in [CODEOWNERS](../../.github/CODEOWNERS).

## Documents

| Change                         | Also change                                                                                                |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Screen, product or tenant      | Its page in [layer 5](../5-system-output/README.md) and [traceability](../5-system-output/traceability.md) |
| A price or limit               | [Worked examples](../5-system-output/examples.md) and the product page                                     |
| A new ability of the portal    | The status in [functional requirements](../2-functional/functional-requirements.md)                        |
| A design decision              | A new [ADR](../adr/README.md)                                                                              |
| Any merged change of behaviour | [Change journal](../evidence/change-journal.md)                                                            |
