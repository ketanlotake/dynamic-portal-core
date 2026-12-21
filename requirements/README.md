# Requirements

Stories are written by the BSA (with or without AI help) and implemented in `config/` by a
developer or an AI agent. Every story has an id, and every piece of config that implements it
says so with `"stories": ["US-001"]`. `pnpm trace` writes [traceability.md](traceability.md).

## Chain

```
requirements/stories/US-xxx.md     what and why (BSA)
        │  "stories": ["US-xxx"]
        ▼
config/screens, config/overrides   how (JSON, checked by pnpm check:config)
        │
        ▼
running app                         what the user sees (pnpm explain shows it without running)
```

## Writing a story

Copy [TEMPLATE.md](TEMPLATE.md) to `stories/US-<next number>.md`. Keep one behaviour per story.
Write acceptance criteria as Given / When / Then with concrete values (ages, limits, labels),
because those values become rules and properties in config.

Name *who* it applies to in **Applies to** (all, a product, a tenant, a sub-tenant). That line
decides which file the change goes in:

| Applies to | File |
| --- | --- |
| everyone | `config/screens/<screen>.json` |
| one product | `config/overrides/<screen>/<product>.json` |
| one tenant (and its sub-tenants) | `config/overrides/<screen>/<tenant>.json` |
| one tenant, one product | `config/overrides/<screen>/<tenant>.<product>.json` |
| one sub-tenant | `config/overrides/<screen>/<sub-tenant>.json` (or `.<product>.json`) |

Status: `draft` → `ready` (agreed, can be built) → `done` (built and checked).
