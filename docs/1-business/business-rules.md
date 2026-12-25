# Business rules

**Layer 1: business.** The rules the [flows](business-flows.md) depend on. Business owners approve them; the portal applies them. The real values are in [products](../5-system-output/README.md) and [tenants](../5-system-output/tenants/README.md). BR-01 to BR-10 have the same subject as in the enterprise UI repository. Status: ✅ supported, ◐ partly, ○ not yet.

## Supported today

| ID    | Rule                                                                                                                                                                            | Applied by                                     | Status                                                            |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------- |
| BR-06 | Each product has its own fields, choices, limits and pricing                                                                                                                    | portal and backend                             | ✅ sample values                                                  |
| BR-07 | A company sells only the products on its list, in its own order and with its own names, and only between the sale dates. A branch follows its parent unless it has its own list | portal                                         | ✅                                                                |
| BR-09 | The payment frequency can change the premium                                                                                                                                    | backend                                        | ✅ sample discount                                                |
| BR-10 | The next screen is chosen by rules, not by a fixed order                                                                                                                        | portal                                         | ✅                                                                |
| BR-11 | A company can ask for extra details, leave a question out, or offer fewer choices                                                                                               | portal                                         | ✅                                                                |
| BR-12 | The insured person's age, on today's business date, must be within the product limits. Age comes from the date of birth and is never typed                                      | portal and backend                             | ✅                                                                |
| BR-13 | Above a given age, a lower maximum cover applies                                                                                                                                | portal only                                    | ◐ the backend does not repeat it                                  |
| BR-14 | The premium must be calculated before review. Changing anything that affects it removes it                                                                                      | portal; the backend calculates again on submit | ✅                                                                |
| BR-15 | Optional cover is offered only with the plans that allow it. If it no longer applies it is not saved or priced                                                                  | portal                                         | ✅                                                                |
| BR-16 | The agent confirms that the illustration was explained before it is created                                                                                                     | portal                                         | ◐ the tick stays when the agent goes back and changes the details |
| BR-17 | Creating an illustration issues one number and a validity date. A repeated request for the same work gets the same number                                                       | backend                                        | ✅                                                                |
| BR-18 | A finished illustration cannot be changed                                                                                                                                       | portal and backend                             | ✅                                                                |
| BR-19 | A code or address format is checked when the format is known                                                                                                                    | portal                                         | ✅                                                                |

## Open

| ID    | Rule                             | Needed                                                                                                            | Status |
| ----- | -------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------ |
| BR-01 | Application lifecycle and fields | Approved states, required fields and who owns them                                                                | ○      |
| BR-02 | Quotation and premium            | Approved rates, rounding and calculation; today's prices are samples                                              | ◐      |
| BR-03 | Underwriting and approval        | Outcomes, who approves, and the request for more information                                                      | ○      |
| BR-04 | Legal steps                      | Content and order of intent confirmation, explanation, suitability, consent and cooling-off, and what is recorded | ○      |
| BR-05 | Dashboard figures                | Approved figures                                                                                                  | ○      |
| BR-08 | Employer requirement             | Which products need it; no field exists                                                                           | ○      |
