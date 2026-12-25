# 0004 Improvements left out

**Status**: accepted (owner's rule: more complexity than benefit = not implemented, reason documented)

| Left out                                                                              | Reason                                                                                                                                 | Look again when                      |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| Checking configuration in parallel (`check:config`)                                   | Almost no gain once each file is read once per run: about 2 s at 50 screens, 10 products and 36 tenants                                | the check takes over 10 s            |
| Checking screens built from the same files only once                                  | About 4.5 s instead of 8 s at twice that size, but errors would no longer name every tenant affected                                   | same                                 |
| `on.change` on a section, instead of `"clear": ["premium"]` on each field             | A new engine feature to save about 8 repeated lines                                                                                    | many sections repeat the same effect |
| Screen, section and operation names in the generated JSON Schemas (autocomplete)      | Every new screen would change the generated files, so pull requests of 50 developers would conflict; `check:config` finds a wrong name | names are written wrong often        |
| Editor checks of properties next to `use`                                             | `check:config` checks them; the schema would need the type of every shared section                                                     | same                                 |
| Finding slow regular expressions, `min` above `max`, or overrides that repeat a value | Rare and seen at once on the screen; a reliable check for slow patterns needs a new dependency                                         | one of them reaches users            |
| A limit for bundle size and page time                                                 | The baseline is in `docs/architecture.md` (Measured); with five sample screens a limit would be a guess                                | real screens exist                   |
