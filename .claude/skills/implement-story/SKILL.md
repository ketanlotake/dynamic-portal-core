---
name: implement-story
description: Implement a requirement story (requirements/stories/US-xxx.md) in this portal by editing JSON config, then verify it. Use when asked to build, implement or do a story or US-id.
---

# Implement a story

1. Read `AGENTS.md` if you have not this session, then the story file in full.
2. Run `pnpm explain <tenant> <product>` for each scope in the story's **Applies to** (use one tenant
   offering each named product when it says "all") to see the current screens and flow.
3. Decide the smallest change. Use the **Applies to** → file table in `requirements/README.md`.
   Prefer editing or adding an override over a new screen; prefer a new screen over code.
   Use only component types and properties from `docs/catalogue.md`.
4. Make the edits. Add `"stories": ["US-xxx"]` to each thing you add or change and a one-line
   `"description"` to each new screen or override file.
5. Run `pnpm verify`. Fix every problem it reports and run it again until it passes.
6. For every acceptance criterion, run `pnpm explain <tenant> <product> <screen>` for the scopes
   involved and check the resolved JSON shows it (field, rule, limit, label, next target).
   If a criterion needs something config cannot express, say so and propose the smallest engine
   change from the table in `AGENTS.md`; do not build engine changes without agreement.
7. Set `status: done` in the story and run `pnpm trace`.
8. Report: files changed, each criterion with how it is met, open questions.
