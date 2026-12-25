# Tenants

> **Traceability** ([all outputs](../traceability.md))
> Serves: BF-28, BF-29, BS-01 to BS-03, BS-12, BS-14, BR-07, BR-11. Implements: FR-01, FR-02, FR-16, FR-17. Quality: NFR-01 and NFR-11 open. Decided by: [ADR 0001](../../adr/0001-configuration-first.md).

Four main tenants; delta has 32 branches. **Source:** [tenants](../../../config/tenants), [offerings](../../../config/offerings). Names and brands are samples.

| Tenant               | Name                  | Colour, corner radius | Differences on screens                                        |
| -------------------- | --------------------- | --------------------- | ------------------------------------------------------------- |
| alpha                | Alpha Insurance       | `#1f4e79`, 8          | none                                                          |
| beta                 | Beta Assurance        | `#00796b`, 12         | Agent code on A102 and A103                                   |
| gamma                | Gamma Mutual          | `#b45309`, 4          | No gender on A102 and A103; Lite health plan from the backend |
| delta                | Delta Insurance       | `#00695c`, 10         | Life terms of 10 and 20 years only                            |
| delta-01 to delta-32 | Delta Branch 01 to 32 | as delta              | as delta, except the three below                              |
| delta-12             |                       | `#7c3aed`             |                                                               |
| delta-20             |                       |                       | Health without dental cover                                   |
| delta-31             |                       |                       | Sells life only                                               |

## Products sold

| Tenant                 | Products, in order                                           |
| ---------------------- | ------------------------------------------------------------ |
| alpha                  | Health as "Medical Care", then Life                          |
| beta                   | Life                                                         |
| gamma                  | Health                                                       |
| delta and its branches | Life, then Health (on sale from 2026-01-01 until 2027-12-31) |
| delta-31               | Life                                                         |

A product that a tenant does not sell answers "page not found", also by its address.
