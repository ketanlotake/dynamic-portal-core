# @portal/engine

Pure TypeScript, used by the browser, the server and the tools. No React, no Node APIs, no caching.

| File             | Does                                          |
| ---------------- | --------------------------------------------- |
| `schema.ts`      | the configuration language (zod)              |
| `rules.ts`       | `evaluate(rule, input)` — the one rule format |
| `expressions.ts` | `compute(expr, input)` — computed values      |
| `scope.ts`       | tenant chain, inheritance, override order     |
| `merge.ts`       | applies one override to a screen              |
| `resolve.ts`     | workspace, resolved screen, menu, next screen |
| `catalogue.ts`   | every component type and property             |
| `fields.ts`      | validation, visible inputs, computed values   |
| `source.ts`      | `ConfigSource` interface                      |
