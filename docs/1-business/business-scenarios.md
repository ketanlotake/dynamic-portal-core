# Business scenarios

**Layer 1: business.** What a user does and what the portal answers, taken from the current behaviour. The scenarios are generic. The same cases with real screens, values and premiums are in [worked examples](../5-system-output/examples.md).

People: an **agent** uses the portal together with a **customer**. A **business owner** decides products and rules.

## 1. Start

| ID    | Given                                                                | When                                          | Then                                                                                     | Rules        |
| ----- | -------------------------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------- | ------------ |
| BS-01 | The company sells several products today                             | The agent opens the portal                    | The products appear in the company's order, with its own names                           | BR-07        |
| BS-02 | A product is outside its sale dates, or the company does not sell it | The agent opens the list or types its address | It is not in the list, and the address does not open                                     | BR-07        |
| BS-03 | A branch has no product list of its own                              | The agent opens the branch                    | The parent's products, home and brand are used; only the branch's own differences change | BR-07, BR-11 |
| BS-04 | Work is in progress                                                  | The agent starts a new illustration           | The form is empty. The earlier work can no longer be reopened                            |              |

## 2. Enter the details

| ID    | Given                                                    | When                                      | Then                                                                                           | Rules        |
| ----- | -------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------- | ------------ |
| BS-05 | An empty form                                            | The agent continues without filling it in | Every missing field says so, and the agent stays on the screen                                 |              |
| BS-06 | A date of birth is entered                               |                                           | The age appears by itself and cannot be typed                                                  | BR-12        |
| BS-07 | The person is too young or too old                       | The agent calculates or continues         | The age limit is shown and nothing is calculated                                               | BR-12        |
| BS-08 | A known postcode is entered                              |                                           | The address fills in. The agent can still change it                                            | BR-19        |
| BS-09 | The agent typed an address on this visit                 | An unknown postcode is entered            | The typed address stays                                                                        |              |
| BS-10 | The address service does not answer                      |                                           | A message at the postcode; the agent can type the address, or change the postcode to ask again |              |
| BS-11 | A plan without the optional cover is chosen              |                                           | The option disappears, and is not saved or priced                                              | BR-15        |
| BS-12 | A choice the company does not offer is sent              |                                           | It is refused, also when the screen is bypassed                                                | BR-11        |
| BS-13 | The person is above the age for the lower maximum        | The cover is higher than allowed          | The limit is shown at the cover                                                                | BR-13        |
| BS-14 | The company needs an extra detail, such as an agent code | It is missing or has the wrong format     | The field says what is expected                                                                | BR-11, BR-19 |

## 3. Calculate the premium

| ID    | Given                          | When                                                                  | Then                                                                                             | Rules |
| ----- | ------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----- |
| BS-15 | Everything needed is entered   | The agent calculates                                                  | The premium appears and the work is saved                                                        | BR-02 |
| BS-16 | No premium has been calculated | The agent continues to the review                                     | The portal asks to calculate it first                                                            | BR-14 |
| BS-17 | A premium is shown             | The agent changes something that affects it                           | The premium disappears and must be calculated again                                              | BR-14 |
| BS-18 | A premium is shown             | The agent changes something that does not affect it, such as the name | The premium stays                                                                                | BR-14 |
| BS-19 | Something is entered           | The agent clears the form and confirms                                | The form returns to its start values. Until the next button, a reload brings the saved work back |       |

## 4. Review and create

| ID    | Given                            | When                                                         | Then                                                                           | Rules        |
| ----- | -------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------ | ------------ |
| BS-20 | The premium is up to date        | The agent continues                                          | Everything entered is shown for review, with the premium                       |              |
| BS-21 | Something is wrong               | The agent goes back                                          | The entered details are still there and can be changed                         |              |
| BS-22 | The explanation is not confirmed | The agent creates the illustration                           | The portal asks for the confirmation                                           | BR-16        |
| BS-23 | The explanation is confirmed     | The agent creates the illustration                           | The portal asks once more, because it cannot be undone. Cancel changes nothing | BR-18        |
| BS-24 | The agent agrees                 |                                                              | One number and a validity date are issued, and the premium is calculated again | BR-14, BR-17 |
| BS-25 | The illustration exists          | The agent opens an earlier screen or uses the browser's Back | The review leads to the result. The entry screen opens as new, empty work      | BR-18        |

## 5. When something goes wrong

| ID    | Given                                                             | When                                       | Then                                                       | Rules |
| ----- | ----------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------- | ----- |
| BS-26 | The agent clicks a button several times                           |                                            | It runs once                                               | BR-17 |
| BS-27 | The same work is open in two tabs                                 | It is saved in one, then used in the other | The second is refused and asks to reload                   |       |
| BS-28 | Both tabs create at the same moment                               |                                            | One succeeds, the other is refused, and one number is used | BR-17 |
| BS-29 | The backend answers too late                                      | The agent creates the illustration again   | The same number is given                                   | BR-17 |
| BS-30 | The backend is not available                                      | The agent presses a button                 | A message; the entered details stay on the screen          |       |
| BS-31 | The agent opens the review by its address, without work           |                                            | The product's start page opens                             |       |
| BS-32 | The agent reloads the page, or closes the tab but not the browser | The same browser opens the portal again    | The last saved work is shown                               |       |
| BS-33 | The agent changes to another product                              |                                            | Each product has its own work in progress                  |       |

## Not possible yet

An agent cannot sign in, find or list saved illustrations, continue on another device, print or send one, or turn it into an application. See the ○ items in [flows](business-flows.md).
