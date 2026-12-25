# @portal/engine

Pure TypeScript, used by the browser, the server and the tools. No React, no Node APIs, no caching.

| File                      | Does                                                                     |
| ------------------------- | ------------------------------------------------------------------------ |
| `schema/`                 | the configuration language (zod): rules, screen, tenant                  |
| `rule-evaluator.ts`       | `evaluateRule(rule, input)` — the one rule format                        |
| `expression-evaluator.ts` | `evaluateExpression(expr, input)` — computed values                      |
| `tenant-scope.ts`         | tenant chain, inheritance, override order                                |
| `component-tree.ts`       | a screen's components: tree of ids + map id → component                  |
| `screen-overrides.ts`     | applies one override; expands shared sections                            |
| `screen-resolver.ts`      | workspace, resolved screen, menu, next screen                            |
| `component-catalogue.ts`  | every component type and property                                        |
| `input-validation.ts`     | validation, visible inputs                                               |
| `screen-values.ts`        | who owns which value: start, `applyInputStates`, what the server accepts |
| `api-contracts.ts`        | requests and answers between browser and portal server                   |
| `config-source.ts`        | `ConfigSource` interface                                                 |
