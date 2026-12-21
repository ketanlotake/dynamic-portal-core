# 0003 BFF with named operations and lookups

**Status**: accepted

**Decision.** The browser only talks to the Next.js server (BFF). The BFF re-checks access and
validation and calls the Spring Boot backend with a service key. Business logic is exposed as named
**operations** and option lists as named **lookups**, each one Spring bean. Screens refer to them
by name (`"operation"`, `"call"`, `"optionsFrom"`); the BFF only forwards names the resolved screen declares.

**Consequences.** Adding backend logic needs no new endpoint and no portal code. The backend never
trusts browser data for results (e.g. the premium is recalculated on submit).
