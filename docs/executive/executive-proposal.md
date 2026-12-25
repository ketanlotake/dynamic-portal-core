# Proposal

## The need

One portal for several insurance companies, their branches and products. About 50 screens are planned. Built separately for each company and product, the same change would be made many times.

## The approach

Screens, rules, companies and products are written as **configuration**. One small program reads it and shows the right screen. A company's file holds only what is different. The server repeats every check, so the browser is never trusted.

## What the demo shows

- Four companies, 32 branches and two products use the same five screens.
- A branch without dental cover is two small difference files; a branch with its own colour is one.
- An illustration goes from entry through premium and review to a numbered result.
- A check reads every screen for every company and product before a change is accepted.

## Alternatives

| Approach                                   | Why not                                               |
| ------------------------------------------ | ----------------------------------------------------- |
| A separate portal per company              | Every change is repeated                              |
| One portal with company conditions in code | Each new company makes the code harder to change      |
| A ready-made form product                  | Not assessed; may be compared before a final decision |

## Risks

| Risk                                 | Answer                                                                                          |
| ------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Configuration becomes hard to follow | Automatic check, and a command that shows which file decides what                               |
| A special case does not fit          | It is added once to the program and is then available to all                                    |
| The demo is mistaken for a product   | [Status](capability-status.md) says what is missing                                             |
| No automated tests today             | Compared by hand; a small set is proposed in the [backlog](../4-technical/technical-backlog.md) |

Cost and time to production are not estimated here. They depend on the open decisions in the [roadmap](roadmap.md).
