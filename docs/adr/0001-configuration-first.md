# 0001 Configuration first

**Status**: accepted

**Context.** 50 screens × 36 tenants × several products cannot be hand-coded per combination, and
50 developers (and AI agents) must be able to change behaviour without touching shared code.

**Decision.** Screens, behaviour, navigation, tenants, products and roles are JSON in `config/`,
checked by schemas and `pnpm check:config`. Code is a generic engine (`packages/engine`),
renderer (`packages/ui`) and host (`apps/web`). Tenant and product names never appear in code.

**Consequences.** Most changes are config-only and reviewed per screen folder. New capabilities
(component type, rule operator, operation, lookup) are added once in the engine or backend and then
used from config everywhere.
