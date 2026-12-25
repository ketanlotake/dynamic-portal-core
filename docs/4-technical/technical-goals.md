# Technical goals

**Layer 4: technical.** What lets the portal meet the requirements and keeps change cheap. Open work is in the [backlog](technical-backlog.md). Status: ✅ supported, ◐ partly, ○ not yet.

| ID    | Goal                                                    | Today                                                                                 | Status |
| ----- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- | ------ |
| TG-01 | A small generic engine; business lives in configuration | `check:config` fails when code names a tenant or product                              | ✅     |
| TG-02 | A change touches few files                              | One folder per screen, one file per difference, generators                            | ✅     |
| TG-03 | No shared state between requests                        | No cache; work is stored in the backend                                               | ✅     |
| TG-04 | The server decides                                      | Checks, results and next screen are decided on the server                             | ✅     |
| TG-05 | One source for each fact                                | One property list gives types, editor schema, checks and [catalogue](../catalogue.md) | ✅     |
| TG-06 | Clear layers                                            | ESLint refuses a wrong import                                                         | ✅     |
| TG-07 | Automatic quality checks                                | Everything except tests                                                               | ◐      |
| TG-08 | Easy to understand for years, also for AI agents        | [AGENTS.md](../../AGENTS.md), `pnpm explain`, decisions, these documents              | ✅     |
| TG-09 | Works on Windows, macOS and Linux                       | Path rules; CI runs on Linux only                                                     | ◐      |
