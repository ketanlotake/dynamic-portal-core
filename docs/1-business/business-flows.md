# Business flows

**Layer 1: business.** The insurance sales flows the portal must support. They name no screen, product or tenant. BF-01 to BF-30 have the same meaning as in the enterprise UI repository, so the two can be compared; the status is that of this portal. Status: ✅ supported, ◐ partly, ○ not yet.

## 1. Pre-sale

| ID    | Flow                                                             | Status                                   | Implemented by      |
| ----- | ---------------------------------------------------------------- | ---------------------------------------- | ------------------- |
| BF-01 | Customer search                                                  | ○                                        | FR-04               |
| BF-02 | Register a prospect                                              | ○                                        |                     |
| BF-03 | Needs analysis and intent confirmation (意向把握)                | ○                                        | BR-04               |
| BF-04 | Product recommendation and comparison                            | ○                                        |                     |
| BF-05 | Quotation: calculate a premium and issue a numbered illustration | ◐ sample prices; no comparing or sharing | FR-07, FR-19, BR-02 |
| BF-06 | Proposal document (設計書)                                       | ○                                        | BR-02               |

## 2. Application (申込)

| ID    | Flow                                                         | Status                                                             | Implemented by |
| ----- | ------------------------------------------------------------ | ------------------------------------------------------------------ | -------------- |
| BF-07 | Policyholder, insured person and agent details               | ◐ insured person, contact and agent code; no separate policyholder | FR-06          |
| BF-08 | Product design and coverage                                  | ✅ sample products                                                 | FR-06, BR-06   |
| BF-09 | Beneficiary                                                  | ○                                                                  | FR-08          |
| BF-10 | Health declaration (告知)                                    | ○                                                                  | FR-14          |
| BF-11 | Important matters explanation (重要事項説明) and suitability | ○ a tick that the illustration was explained is not this           | BR-04          |
| BF-12 | Identity verification (本人確認)                             | ○                                                                  | FR-15          |
| BF-13 | Document upload                                              | ○                                                                  | FR-15          |
| BF-14 | Review and correct before submitting                         | ✅                                                                 | FR-07          |
| BF-15 | Consent and e-signature                                      | ○                                                                  | FR-15          |
| BF-16 | First premium payment                                        | ○                                                                  | FR-15          |
| BF-17 | Submit and receipt                                           | ◐ an illustration with a number, not an application                | FR-07, FR-22   |
| BF-18 | Save a draft and continue later                              | ◐ same browser only                                                | FR-12, FR-13   |

## 3. After submission

| ID    | Flow                                       | Status | Implemented by |
| ----- | ------------------------------------------ | ------ | -------------- |
| BF-19 | Underwriting (審査)                        | ○      | BR-03          |
| BF-20 | Requests for more information              | ○      | BR-03          |
| BF-21 | Supervisor or branch approval              | ○      | BR-03          |
| BF-22 | Policy issue (成立) and certificate (証券) | ○      | BR-01          |
| BF-23 | Cooling-off and cancellation               | ○      | BR-04          |

## 4. Agent and management

| ID    | Flow                              | Status                                 | Implemented by |
| ----- | --------------------------------- | -------------------------------------- | -------------- |
| BF-24 | Dashboard                         | ◐ a start page per product; no figures | FR-05          |
| BF-25 | List of saved work and its status | ○                                      | FR-13          |
| BF-26 | Agent hierarchy                   | ○                                      | NFR-01         |
| BF-27 | Commission                        | ○                                      |                |

## 5. Across all flows

| ID    | Flow                                         | Status                          | Implemented by |
| ----- | -------------------------------------------- | ------------------------------- | -------------- |
| BF-28 | Every flow can differ per tenant and product | ✅                              | FR-16, FR-17   |
| BF-29 | Sign-in, tenant and product selection        | ◐ product selection; no sign-in | FR-01          |
| BF-30 | Audit trail                                  | ○                               | NFR-04         |

## The flow that works today

1. Choose a product the company sells today (BF-29).
2. Start a new illustration, enter the person, contact and cover (BF-07, BF-08).
3. Calculate the premium. It must be up to date before going on (BF-05).
4. Review everything, go back to correct it, and confirm that it was explained (BF-14).
5. Create the illustration. It gets a number and a validity date, and is locked (BF-17).

Step by step, with what can go wrong: [scenarios](business-scenarios.md).
