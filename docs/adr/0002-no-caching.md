# 0002 No caching

**Status**: accepted (owner's decision)

**Decision.** No cache of configuration or resolved screens in the portal. Every request reads the
files it needs. Changes are visible immediately and there is no invalidation logic.

`pnpm check:config` reads everything and then ends, so it reads each file once per run (`createReadOnceSource` in
`tools/tool-helpers.ts`). Nothing in the portal uses that.

**Consequences.** Performance comes from reading only what a request needs, in parallel, and keeping
resolution pure and cheap (see architecture.md). Revisit only with measurements.
