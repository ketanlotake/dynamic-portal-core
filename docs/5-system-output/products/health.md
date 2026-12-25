# Health

> **Traceability** ([all outputs](../traceability.md))
> Serves: BF-08, BS-11, BR-06, BR-12, BR-15. Implements: FR-06, FR-14, FR-16, FR-19, FR-20. Quality: NFR-05. Decided by: [ADR 0001](../../adr/0001-configuration-first.md).

Medical insurance. **Source:** [product](../../../config/products/health.json), [fields](../../../config/screens/illustration-registration/overrides/health.json), [review rows](../../../config/screens/illustration-confirmation/overrides/health.json), [price](../../../backend/src/main/java/com/portal/backend/illustration/HealthPricing.java). Sample values, not approved.

## Fields

| Field id       | Label                 | Values                                                               |
| -------------- | --------------------- | -------------------------------------------------------------------- |
| `healthPlan`   | Plan                  | Required: Basic, Plus or Premium, from the backend (gamma also Lite) |
| `hospitalDays` | Hospital days covered | Required: 60 (default) or 120 days                                   |
| `dental`       | Add dental cover      | Only with Plus and Premium; not offered by delta-20                  |

## Price

| Part     | Effect                                                 |
| -------- | ------------------------------------------------------ |
| Plan     | Lite ¥1,200, Basic ¥1,800, Plus ¥2,900, Premium ¥4,300 |
| Age      | plus 2.5% for each year above 30                       |
| 120 days | × 1.15                                                 |
| Smoker   | × 1.3                                                  |
| Dental   | plus ¥900 at the end                                   |

Rounded to a yen. Real premiums: [worked examples](../examples.md#health).
