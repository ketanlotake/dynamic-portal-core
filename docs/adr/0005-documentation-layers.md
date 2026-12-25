# 0005 Documents in five layers

**Status**: accepted (owner's decision)

**Context.** The documents explained the technical design but not which business need each part serves.

**Decision.** The same layers as the enterprise UI repository: 1 business, 2 functional, 3 non-functional,
4 technical, 5 system output. Layers 1 to 3 name no screen, product or tenant. Each output links back to
what it serves. Flow and requirement ids mean the same in both repositories; new ones get the next number.

**Consequences.** `docs/architecture.md`, `docs/adr/` and `docs/catalogue.md` keep their place, because the
generator, CI and code refer to them. A pull request that changes behaviour changes its page too.
