# Traceability

**Layer 5: system output.** One row per output. Read across to see why it exists; search for an id, such as FR-19, to see what it affects. Each page repeats its row.

Ids: [flows](../1-business/business-flows.md) (BF), [scenarios](../1-business/business-scenarios.md) (BS), [rules](../1-business/business-rules.md) (BR), [functional](../2-functional/functional-requirements.md) (FR), [non-functional](../3-non-functional/non-functional-requirements.md) (NFR), [decisions](../adr/README.md).

| Output                                   | Flows and rules                                   | Scenarios                      | Functional                                      | Non-functional      | Decisions  |
| ---------------------------------------- | ------------------------------------------------- | ------------------------------ | ----------------------------------------------- | ------------------- | ---------- |
| [A100 Select a product](screens/A100.md) | BF-29, BR-07                                      | BS-01, BS-02                   | FR-01, FR-02                                    | NFR-01 open         | 0001       |
| [A101 Home](screens/A101.md)             | BF-24                                             | BS-04                          | FR-02, FR-05                                    | NFR-01 open         | 0001       |
| [A102 Registration](screens/A102.md)     | BF-05, BF-07, BF-08, BR-06, BR-09, BR-11 to BR-15 | BS-05 to BS-19                 | FR-06, FR-14, FR-16, FR-17, FR-19, FR-20, FR-21 | NFR-05, NFR-10      | 0001, 0003 |
| [A103 Confirmation](screens/A103.md)     | BF-14, BF-17, BR-14, BR-16 to BR-18               | BS-20 to BS-24, BS-26 to BS-31 | FR-03, FR-07, FR-10, FR-11, FR-19               | NFR-05              | 0003       |
| [A104 Completion](screens/A104.md)       | BF-17, BR-17, BR-18                               | BS-24, BS-25                   | FR-07, FR-22                                    | NFR-03, NFR-04 open | 0003       |
| [Life](products/life.md)                 | BF-08, BR-06, BR-09, BR-12, BR-13                 | BS-13                          | FR-06, FR-14, FR-16, FR-19                      | NFR-05              | 0001       |
| [Health](products/health.md)             | BF-08, BR-06, BR-12, BR-15                        | BS-11                          | FR-06, FR-14, FR-16, FR-19, FR-20               | NFR-05              | 0001       |
| [Tenants](tenants/README.md)             | BF-28, BF-29, BR-07, BR-11                        | BS-01 to BS-03, BS-12, BS-14   | FR-01, FR-02, FR-16, FR-17                      | NFR-01, NFR-11 open | 0001       |

Not tied to one output: BS-32 and BS-33 (work in progress, FR-13), BR-10 (next screen by rules, FR-10), BR-19 (formats, FR-14), FR-18 (generators).

## Not built

No output serves BF-01 to BF-04, BF-06, BF-09 to BF-13, BF-15, BF-16, BF-19 to BF-23, BF-25 to BF-27 or BF-30, nor FR-04, FR-08, FR-09, FR-12 or FR-15.
