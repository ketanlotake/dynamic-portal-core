# @portal/engine

Pure TypeScript, used by the browser, the server and the tools. No React, no Node APIs, no caching.

| File             | Does                                                             |
| ---------------- | ---------------------------------------------------------------- |
| `schema/`        | the configuration language (zod): rules, screen, tenant          |
| `rules.ts`       | `evaluate(rule, input)` — the one rule format                    |
| `expressions.ts` | `compute(expr, input)` — computed values                         |
| `scope.ts`       | tenant chain, inheritance, override order                        |
| `tree.ts`        | a screen's components: tree of ids + map id → component          |
| `override.ts`    | applies one override; expands shared sections                    |
| `resolve.ts`     | workspace, resolved screen, menu, next screen                    |
| `catalogue.ts`   | every component type and property                                |
| `fields.ts`      | validation, visible inputs                                       |
| `values.ts`      | start values, computed values, what the server accepts and saves |
| `contracts.ts`   | requests and answers between browser and portal server           |
| `source.ts`      | `ConfigSource` interface                                         |
