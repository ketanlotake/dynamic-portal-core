# Business goals

**Layer 1: business.** Read first. The goals lead to the [flows](business-flows.md), [rules](business-rules.md) and [scenarios](business-scenarios.md). Status: ✅ supported, ◐ partly, ○ not yet. "Supported" means it works in the demo, not that it is approved for production.

| ID    | Goal                                                    | Measure                                                     | Status                                                                              |
| ----- | ------------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| BG-01 | One portal for many tenants, products and screens       | 50 screens, 10 products and 36 tenants on one code base     | ◐ the configuration check was measured at that size; 5 screens and 2 products exist |
| BG-02 | Write only what differs                                 | A tenant or product file holds only its differences         | ✅                                                                                  |
| BG-03 | Add a screen, product or tenant with little effort      | Configuration files and a generator, no portal code         | ✅ backend logic is still needed for new prices                                     |
| BG-04 | A consistent look with each company's own brand         | One theme; name, colour and corner radius per tenant        | ✅                                                                                  |
| BG-05 | A safe sales flow                                       | The server repeats every check; finished work cannot change | ✅ demo                                                                             |
| BG-06 | Support the full insurance sales lifecycle              | Pre-sale, application, after submission and agent flows     | ◐ illustration only                                                                 |
| BG-07 | Change that can be traced                               | Decision records, pull requests and evidence                | ✅                                                                                  |
| BG-08 | Many developers and AI agents can work at the same time | One folder per screen, two teams, automatic checks          | ✅                                                                                  |
