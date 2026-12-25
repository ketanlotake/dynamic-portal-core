# Dynamic Portal: documentation

**Baseline:** a demo with five screens, two products, four main tenants and 32 sub-tenants. The code and `config/` define the behaviour; these documents explain it. Prices, texts and rules are samples, not approved by an insurer.

## Reading order: requirements first

The order follows the system design: business first, then functional, non-functional and technical; what was built comes last. Layers 1 to 3 are generic and name no screen, product or tenant. Every item has a status: ✅ supported, ◐ partly, ○ not yet.

| Layer            | Document                                                                                                                                                                                                                                                                        | Question answered                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 1 Business       | [Goals](1-business/goals.md) (BG)                                                                                                                                                                                                                                               | What is the portal for, and how is success measured?               |
| 1 Business       | [Flows](1-business/business-flows.md) (BF)                                                                                                                                                                                                                                      | Which insurance sales flows must it support?                       |
| 1 Business       | [Rules](1-business/business-rules.md) (BR)                                                                                                                                                                                                                                      | Which rules do the flows need?                                     |
| 1 Business       | [Scenarios](1-business/business-scenarios.md) (BS)                                                                                                                                                                                                                              | What happens, step by step, when it goes well and when it doesn't? |
| 2 Functional     | [Functional requirements](2-functional/functional-requirements.md) (FR)                                                                                                                                                                                                         | What must the portal do?                                           |
| 3 Non-functional | [Non-functional requirements](3-non-functional/non-functional-requirements.md) (NFR)                                                                                                                                                                                            | How secure, fast, available and accessible must it be?             |
| 4 Technical      | [Technical goals](4-technical/technical-goals.md) (TG), [backlog](4-technical/technical-backlog.md)                                                                                                                                                                             | Which engineering goals keep change cheap, and what is open?       |
| 4 Technical      | [Architecture](architecture.md), [decisions](adr/README.md), [component catalogue](catalogue.md)                                                                                                                                                                                | How is it built, and why?                                          |
| 4 Technical      | [Request walkthrough](4-technical/request-walkthrough.md), [developer handbook](4-technical/developer-handbook.md), [design principles](4-technical/design-principles.md), [engineering governance](4-technical/engineering-governance.md)                                      | How does one request run, how do I change it, and what is checked? |
| 5 System output  | [What was built](5-system-output/README.md): [screens](5-system-output/screens/README.md), [products](5-system-output/README.md), [tenants](5-system-output/tenants/README.md), [worked examples](5-system-output/examples.md), [traceability](5-system-output/traceability.md) | What was built, and which requirement does it come from?           |

`architecture.md`, `adr/` and `catalogue.md` belong to layer 4. They stay where they are because the generator, CI and code refer to them.

## Other records

- For leadership: [executive](executive/README.md).
- History: [change journal](evidence/change-journal.md), [verification](evidence/verification.md).
- Set up and run: [README](../README.md). Rules for changes: [AGENTS.md](../AGENTS.md), [CONTRIBUTING.md](../CONTRIBUTING.md). Configuration files: [config/README.md](../config/README.md). Backend: [backend/README.md](../backend/README.md).

## Maintenance

- Change the documents in the same pull request as the behaviour. One topic has one owner page; others link to it.
- A new screen, product or tenant with its own behaviour gets a page or row in layer 5 and in [traceability](5-system-output/traceability.md).
- Links between layers point from the output back to layers 1 to 4. A requirement never names a screen, product or tenant.
