# Verification

Dated results. They show what was true at that version, not the state of CI today.

## 2026-12-25, main at 789fc83 (after PR 16)

Production build with the sample backend, on Linux.

| What                                                                                                                  | Result                                                    |
| --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Every example in [worked examples](../5-system-output/examples.md): premiums, messages and pages not found            | As written there                                          |
| Whole illustration in the browser for 6 tenant and product pairs, 123 screen states, against the version before PR 16 | The same, except the illustration numbers                 |
| Five submits of the same work at the same moment                                                                      | One accepted, four refused, one number used               |
| Backend answer held back for 11 s, then submitted again                                                               | An error, then the first number                           |
| Three fast clicks on Calculate, Next and Create                                                                       | One request each                                          |
| Work changed in another tab                                                                                           | Refused with a message                                    |
| `pnpm check:config`                                                                                                   | 36 tenants, 2 products, 5 screens, 312 views, no mistakes |

Not tested: Windows, tablets, screen readers, many users at once, a backend with a real database.
