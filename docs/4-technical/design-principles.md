# Design principles

**Layer 4: technical.** Decided rules in one place. The linked source wins when they differ.

## Owner's rules

| Principle                                                                                         | Source                                            |
| ------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| Design business first, then functional, non-functional and technical; the output comes last       | [ADR 0005](../adr/0005-documentation-layers.md)   |
| Layers 1 to 3 never name a screen, product or tenant                                              | [ADR 0005](../adr/0005-documentation-layers.md)   |
| No fixed process steps: the button's `next` rules choose the next screen                          | [Architecture](../architecture.md#request-flow)   |
| No caching                                                                                        | [ADR 0002](../adr/0002-no-caching.md)             |
| No automated tests at this stage                                                                  | [AGENTS.md](../../AGENTS.md)                      |
| An improvement that adds more complexity than benefit is not made, and the reason is written down | [ADR 0004](../adr/0004-left-out.md)               |
| Keep changes small; use the theme and ready-made components before writing new ones               | [Look and feel](../architecture.md#look-and-feel) |

## Architecture

| Principle                                                              | Source                                                          |
| ---------------------------------------------------------------------- | --------------------------------------------------------------- |
| Configuration first; code only for a new capability                    | [ADR 0001](../adr/0001-configuration-first.md)                  |
| Tenant and product names appear only in `config/`                      | [AGENTS.md](../../AGENTS.md)                                    |
| The browser never calls the backend, and its values are never trusted  | [ADR 0003](../adr/0003-bff-operations-lookups.md)               |
| Browser and server use the same functions for rules, values and checks | [Who owns which value](../architecture.md#who-owns-which-value) |
| Never hide an error of a file or a call                                | [When something fails](../architecture.md#when-something-fails) |

## Configuration

| Principle                                                                       | Source                                       |
| ------------------------------------------------------------------------------- | -------------------------------------------- |
| A difference is a small file named after its scope; the more specific file wins | [config/README.md](../../config/README.md)   |
| A part used on many screens is a shared section                                 | [config/README.md](../../config/README.md)   |
| A field that affects a result clears that result                                | [AGENTS.md](../../AGENTS.md)                 |
| One field id is one saved value, with the same kind of value on every screen    | [AGENTS.md](../../AGENTS.md)                 |
| An operation that must happen once uses the request's `key`                     | [backend/README.md](../../backend/README.md) |

## Open suggestions

Not decided. When one is, move it to a table above or to [ADR 0004](../adr/0004-left-out.md).

| Suggestion                                        | Why                                                   |
| ------------------------------------------------- | ----------------------------------------------------- |
| Common buttons (such as Back) in one shared place | Every screen with a flow repeats them                 |
| Build a review screen from the entry screen       | Review rows are written by hand, also in tenant files |
