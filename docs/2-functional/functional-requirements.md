# Functional requirements

**Layer 2: functional.** What the portal must do for the [business flows](../1-business/business-flows.md) and [scenarios](../1-business/business-scenarios.md). They name no screen, product or tenant. FR-01 to FR-18 have the same subject as in the enterprise UI repository. Status: ✅ supported, ◐ partly, ○ not yet.

## Access and navigation

| ID    | Requirement                                                                                                                                   | Status | Notes                                                                                        |
| ----- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------------- |
| FR-01 | Sign-in, and tenant and product selection                                                                                                     | ◐      | Selection works. There is no sign-in: everyone who can reach the portal can use every screen |
| FR-02 | Every page and request checks that the tenant sells the product and that the screen is available there; the menu shows only screens that open | ◐      | No permissions per user, because there are no users                                          |
| FR-03 | Open a screen by its address only when the work has reached it; otherwise go to where the work is                                             | ✅     |                                                                                              |
| FR-10 | The next screen is chosen by rules on the button; progress bar; Back returns to the previous screen                                           | ✅     | [ADR 0001](../adr/0001-configuration-first.md)                                               |

## Core capabilities

| ID    | Requirement                                                                                                | Status | Notes                                              |
| ----- | ---------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------- |
| FR-04 | Customer search                                                                                            | ○      |                                                    |
| FR-05 | Start page per product, with figures                                                                       | ◐      | Start page with one button; no figures (BR-05)     |
| FR-06 | Entry of the insured person, contact and product design                                                    | ✅     | Parties: insured person only                       |
| FR-07 | Review, go back to correct, confirm, submit, and a result with a number                                    | ✅     | Back opens the whole entry screen, not one section |
| FR-19 | Calculate the premium in the backend; remove it when what it depends on changes; calculate again on submit | ✅     | Sample prices                                      |
| FR-20 | Option lists and address lookup from the backend                                                           | ✅     | Sample data                                        |
| FR-22 | Finished work is locked and shown only as a result                                                         | ✅     |                                                    |

## Process and steps

| ID    | Requirement                                                   | Status | Notes                                                                                |
| ----- | ------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| FR-08 | The same screen in several steps, for example once per person | ○      | A field id is saved once per piece of work, so a second person needs other ids today |
| FR-09 | A smaller process inside another                              | ○      |                                                                                      |

## Save and resume

| ID    | Requirement                                                                   | Status | Notes                                                                                               |
| ----- | ----------------------------------------------------------------------------- | ------ | --------------------------------------------------------------------------------------------------- |
| FR-11 | Safe repeat after an uncertain save, no double submission; find saved records | ◐      | Repeats are safe; there is no search                                                                |
| FR-12 | Save, and save and exit                                                       | ○      | Every button that runs saves. A save button without checks can be configured, but no screen has one |
| FR-13 | Continue later; list of saved work                                            | ◐      | Same browser, one piece of work per tenant and product, until the browser is closed. No list        |

## Data entry, validation and integration

| ID    | Requirement                                                                                                                                       | Status | Notes                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------------------------------- |
| FR-14 | The same checks in browser and server; show, hide, require, disable and calculate fields by rule; changes that set, clear or look up other fields | ✅     | [Who owns which value](../architecture.md#who-owns-which-value) |
| FR-15 | Document upload, identity check, e-signature and payment                                                                                          | ○      | Needed by BF-12, BF-13, BF-15 and BF-16                         |
| FR-21 | A failed or late service gives a clear message, keeps what was entered and can be tried again                                                     | ✅     | [When something fails](../architecture.md#when-something-fails) |

## Presentation and configuration

| ID    | Requirement                                                                                    | Status | Notes                                                      |
| ----- | ---------------------------------------------------------------------------------------------- | ------ | ---------------------------------------------------------- |
| FR-16 | Differences per product, tenant, branch and their combinations, written only where they differ | ✅     | [config/README.md](../../config/README.md)                 |
| FR-17 | Shared sections, main column with side panel, screens with or without menu                     | ✅     |                                                            |
| FR-18 | Create a screen, product or tenant with a generator; show what one tenant and product get      | ✅     | [Developer handbook](../4-technical/developer-handbook.md) |
