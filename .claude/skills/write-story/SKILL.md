---
name: write-story
description: Help a BSA write or improve a requirement story for this portal in the repository's template. Use when asked to write, draft, refine or review a user story or requirement.
---

# Write a story

1. Read `requirements/README.md`, `requirements/TEMPLATE.md` and `requirements/traceability.md`
   so the new story does not repeat an existing one. Next id = highest `US-` number + 1.
2. Ask only what is missing to fill the template: role, capability, benefit, who it applies to,
   and concrete values (limits, options, labels, ages, formats). Do not invent business values;
   leave them as open questions in **Notes**.
3. One behaviour per story. Split stories that cover several screens or several scopes with different rules.
4. Acceptance criteria: numbered Given / When / Then, each testable by looking at the screen,
   with concrete values. Include what is hidden or not allowed, not only the happy path.
5. Fill the **Data** table for every field with type from `docs/catalogue.md`
   (text, number, date, select, radio, checkbox, email, textarea), required, and rules.
6. Keep *Story* and *Acceptance criteria* generic; tenant and product names go in **Applies to**.
7. Save as `requirements/stories/US-xxx.md` with `status: draft`, run `pnpm check:config`, and
   show the story for review. Set `ready` only when the BSA agrees.
