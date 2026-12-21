# 0002 No caching

**Status**: accepted (owner's decision)

**Decision.** No cache of configuration or resolved screens in the portal. Every request reads the
files it needs. Changes are visible immediately and there is no invalidation logic.

**Consequences.** Performance comes from reading only what a request needs, in parallel, and keeping
resolution pure and cheap (see architecture.md). Revisit only with measurements.
