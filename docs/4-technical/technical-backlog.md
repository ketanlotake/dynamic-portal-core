# Technical backlog

**Layer 4: technical.** Open work, not a promise. The owner decides what is started. Business work is in the ○ items of [flows](../1-business/business-flows.md) and [rules](../1-business/business-rules.md). Ideas that were rejected are in [ADR 0004](../adr/0004-left-out.md).

## Before real use

| ID    | Work                                                                                             | Requirement                      |
| ----- | ------------------------------------------------------------------------------------------------ | -------------------------------- |
| TB-01 | Sign-in, users and permissions, checked in `openScreen` (`apps/web/src/server/screen-access.ts`) | NFR-01, FR-01, FR-02             |
| TB-02 | A database behind `InstanceRepository`, with the issued numbers and their keys                   | NFR-03, NFR-05                   |
| TB-03 | A list of saved work, and continuing it from another browser                                     | FR-13, BF-25                     |
| TB-04 | Approved prices, limits and rounding from the insurer                                            | BR-02                            |
| TB-05 | Audit trail and retention                                                                        | NFR-04                           |
| TB-06 | Deployment, secrets, targets, monitoring and load test                                           | NFR-02, NFR-06 to NFR-09, NFR-13 |

## Gaps in today's logic

| ID    | Gap                                                                                                   | Effect                                                                    | Possible fix                                         |
| ----- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------- |
| TB-07 | The confirmation tick is saved when the agent goes back, and stays after the details change           | An illustration can be created with a confirmation given for other values | Clear the tick when work returns to the entry screen |
| TB-08 | The lower maximum cover from a given age is checked by the portal only                                | Another caller of the backend could exceed it                             | Repeat the check in the pricing bean                 |
| TB-09 | The sample life price uses decimal numbers that are not exact                                         | An amount that ends in exactly half a yen can round down                  | Exact decimals, together with TB-04                  |
| TB-10 | The annual payment choice lowers the amount by the discount, but the label still says monthly premium | The amount can be misread                                                 | Decide the meaning with TB-04                        |

## Engineering

| ID    | Work                                                                                            | Requirement    |
| ----- | ----------------------------------------------------------------------------------------------- | -------------- |
| TB-11 | A small set of automated engine tests. Needs the owner's decision, because the rule is no tests | TG-07          |
| TB-12 | Names of both teams in `CODEOWNERS`, and protection of `main`                                   | TG-07          |
| TB-13 | Two languages: texts per language in configuration, and the engine's own messages               | NFR-12         |
| TB-14 | Accessibility check, tablet test and picture comparison per brand                               | NFR-10, NFR-11 |
| TB-15 | A repeated screen or section, for example one per person                                        | FR-08          |
| TB-16 | A CI run on Windows                                                                             | TG-09          |
