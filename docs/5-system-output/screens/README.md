# Screens

| Code            | Screen                    | Id and address                                  | Level   |
| --------------- | ------------------------- | ----------------------------------------------- | ------- |
| [A100](A100.md) | Select a product          | `product-selection`, `/<tenant>`                | tenant  |
| [A101](A101.md) | Home                      | `home`, `/<tenant>/<product>`                   | product |
| [A102](A102.md) | Illustration Registration | `/<tenant>/<product>/illustration-registration` | product |
| [A103](A103.md) | Confirmation              | `/<tenant>/<product>/illustration-confirmation` | product |
| [A104](A104.md) | Completion                | `/<tenant>/<product>/illustration-completion`   | product |

```text
A100 ──► A101 ──► A102 ──► A103 ──► A104
                   ▲  ◄──Back──┘       │
                   └──New illustration─┤
          A101 ◄──────────Home─────────┘
```

The next free code is A105. The codes are not the same as in the enterprise UI repository. Use the [template](template.md) for a new screen.
