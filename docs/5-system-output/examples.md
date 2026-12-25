# Worked examples

The [business scenarios](../1-business/business-scenarios.md) with real screens and values. They were run against the portal; see [verification](../evidence/verification.md). They can be used as a demo script or as acceptance checks. When a price or limit changes, change this page too.

## Common entries

Hana Sato, female, office worker, not a smoker, hana@example.com, postcode 100-0001, **aged 36**.

## Life

alpha, Life. Sum assured ¥10,000,000, term 20 years, monthly, no rider, unless the row says otherwise.

| Example | Change                   | Expected                                             | Scenario |
| ------- | ------------------------ | ---------------------------------------------------- | -------- |
| L1      | none                     | ¥1,150                                               | BS-15    |
| L2      | Accident rider           | ¥1,630                                               | BS-15    |
| L3      | Annual payment           | ¥1,092                                               | BS-15    |
| L4      | Smoker                   | ¥1,840                                               | BS-15    |
| L5      | Aged 18                  | ¥690                                                 | BS-15    |
| L6      | Aged 75                  | ¥5,175                                               | BS-15    |
| L7      | Aged 17 or 76            | "The insured must be 18 to 75 years old"             | BS-07    |
| L8      | Aged 60, ¥30,000,000     | ¥15,525                                              | BS-13    |
| L9      | Aged 60, ¥30,000,001     | "From age 60 the sum assured is at most ¥30,000,000" | BS-13    |
| L10     | Aged 59, ¥50,000,000     | ¥12,650                                              | BS-13    |
| L11     | ¥999,999 or ¥100,000,001 | "Minimum is 1000000" or "Maximum is 100000000"       | BS-05    |

## Health

alpha, Health. Plan Basic, 60 days, no dental, unless the row says otherwise.

| Example | Change                                     | Expected                      | Scenario |
| ------- | ------------------------------------------ | ----------------------------- | -------- |
| H1      | none                                       | ¥2,070                        | BS-15    |
| H2      | Plus                                       | ¥3,335                        | BS-15    |
| H3      | Plus with dental                           | ¥4,235                        | BS-15    |
| H4      | Plus with dental, 120 days                 | ¥4,735                        | BS-15    |
| H5      | Premium, smoker                            | ¥6,429                        | BS-15    |
| H6      | Dental ticked with Plus, then Basic chosen | The option disappears; ¥2,070 | BS-11    |
| H7      | Postcode 1000001                           | "Format: 123-4567"            | BS-05    |

## Tenants

| Example | Tenant and product                       | Entry                                  | Expected                         | Scenario     |
| ------- | ---------------------------------------- | -------------------------------------- | -------------------------------- | ------------ |
| T1      | beta, Life                               | No agent code                          | "Required"                       | BS-14        |
| T2      | beta, Life                               | Agent code X1                          | "Format: B followed by 4 digits" | BS-14        |
| T3      | beta, Life                               | Agent code B1234                       | ¥1,150                           | BS-14        |
| T4      | gamma, Health                            | Plan Lite; there is no gender question | ¥1,380                           | BS-03        |
| T5      | alpha, Health                            | Plan Lite sent without the screen      | "Choose one of the options"      | BS-12        |
| T6      | delta or delta-05, Life                  | Term 30 years sent without the screen  | "Choose one of the options"      | BS-03, BS-12 |
| T7      | delta-20, Health                         | Plus; dental sent without the screen   | Ignored; ¥3,335                  | BS-12        |
| T8      | beta Health, gamma Life, delta-31 Health | Open the address                       | Page not found                   | BS-02        |

## From start to finish

alpha, Life, with the common entries.

1. Open `/alpha`. Medical Care and Life are listed. Choose Life, then **New illustration**. (BS-01, BS-04)
2. Choose **Next** on the empty form. The fields say "Required", and "Calculate the premium before continuing" is at the top. (BS-05, BS-16)
3. Enter the details. The age appears by itself, and the address becomes "Chiyoda, Chiyoda-ku, Tokyo". (BS-06, BS-08)
4. **Calculate premium**: ¥1,150. (BS-15)
5. Tick Smoker: "Not calculated". Untick it and calculate again. (BS-17)
6. Change the first name: the premium stays. Choose **Next**. (BS-18, BS-20)
7. **Create illustration** without the tick: "Required". (BS-22)
8. Tick it and choose **Create illustration**, then confirm the question. A number like `IL-ALPHA-LIFE-001001` appears, valid for 30 days. (BS-23, BS-24)
9. Open the confirmation address again: the result is shown. **New illustration** opens an empty form. (BS-25)
