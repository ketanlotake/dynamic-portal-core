# Life

> **Traceability** ([all outputs](../traceability.md))
> Serves: BF-08, BS-13, BR-06, BR-09, BR-12, BR-13. Implements: FR-06, FR-14, FR-16, FR-19. Quality: NFR-05. Decided by: [ADR 0001](../../adr/0001-configuration-first.md).

Term life insurance. **Source:** [product](../../../config/products/life.json), [fields](../../../config/screens/illustration-registration/overrides/life.json), [review rows](../../../config/screens/illustration-confirmation/overrides/life.json), [price](../../../backend/src/main/java/com/portal/backend/illustration/LifePricing.java). Sample values, not approved.

## Fields

| Field id           | Label             | Values                                                                |
| ------------------ | ----------------- | --------------------------------------------------------------------- |
| `sumAssured`       | Sum assured       | Required, ¥1,000,000 to ¥100,000,000; from age 60 at most ¥30,000,000 |
| `termYears`        | Term              | Required: 10, 20 or 30 years (delta: 10 or 20)                        |
| `paymentFrequency` | Payment frequency | Required: Monthly (default) or Annual (5% discount), from the backend |
| `accidentRider`    | Accident rider    | Off by default                                                        |

## Price

Sum assured ÷ 1,000 × rate, rounded to a yen.

| Part           | Effect                                                        |
| -------------- | ------------------------------------------------------------- |
| Rate by age    | under 30: 0.06; 30 to 44: 0.10; 45 to 59: 0.22; from 60: 0.45 |
| Term           | plus 1.5% for each year above 10                              |
| Smoker         | × 1.6                                                         |
| Accident rider | plus ¥480                                                     |
| Annual payment | × 0.95 at the end                                             |

Real premiums: [worked examples](../examples.md#life).

## Open points

Rounding of half a yen and the meaning of the annual amount (TB-09, TB-10).
