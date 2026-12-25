# Non-functional requirements

**Layer 3: non-functional.** How well the portal must work. They apply to every [output](../5-system-output/README.md). NFR-01 to NFR-13 have the same subject as in the enterprise UI repository. Status: ✅ supported, ◐ partly, ○ not yet.

## Supported today

| Area                    | Today                                                                                                                               | Status                                  |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Request isolation       | No shared state and no cache in the portal ([ADR 0002](../adr/0002-no-caching.md)); tenant and product always come from the address | ✅                                      |
| Data in the browser     | Only the fields of the open screen; the work is known by a cookie that scripts cannot read                                          | ✅                                      |
| Server is the authority | Every check runs again on the server; calculated values and results are never taken from the browser                                | ✅                                      |
| Limits                  | 10 s for a backend call, 25 s and 60 s for the browser                                                                              | ✅                                      |
| Quality gates           | Configuration, format, lint, types and builds in CI                                                                                 | ◐ no automated tests (owner's decision) |

## Requirements

Do not choose an identity provider, database or retention period before the business and infrastructure decisions are made.

| ID     | Area          | Requirement                                              | Today                                                                                                   | Status |
| ------ | ------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------ |
| NFR-01 | Security      | Company sign-in, session end, access per user and tenant | None. One place is ready for the check (`openScreen`)                                                   | ○      |
| NFR-02 | Security      | Secure deployment: encryption, secrets, network limits   | The portal and backend share a key; its default is for local use only                                   | ○      |
| NFR-03 | Data          | Permanent storage, separated per tenant                  | In the backend's memory; a restart loses all work                                                       | ○      |
| NFR-04 | Data          | Audit trail, retention and deletion                      | None                                                                                                    | ○      |
| NFR-05 | Data          | A repeated request has no second effect                  | One number per piece of work and version; a save on old data is refused. Lost on restart, like all data | ◐      |
| NFR-06 | Performance   | Load tests with many tenants and users                   | Single requests measured ([Measured](../architecture.md#measured)); no load test                        | ◐      |
| NFR-07 | Performance   | Agreed targets for speed and availability                | None                                                                                                    | ○      |
| NFR-08 | Availability  | Health checks and recovery                               | Backend health address; time limits; clear errors                                                       | ◐      |
| NFR-09 | Availability  | Release, rollback, backup                                | None                                                                                                    | ○      |
| NFR-10 | Accessibility | Agreed standard, keyboard, screen reader, tablet         | Labels, focus on the first mistake; not audited                                                         | ◐      |
| NFR-11 | Consistency   | Visual comparison per tenant and brand                   | One theme; compared by hand                                                                             | ◐      |
| NFR-12 | Language      | English and Japanese                                     | English only; texts of the engine are in code                                                           | ○      |
| NFR-13 | Observability | Logs, metrics and traces without personal data           | One correlation id through portal and backend logs; no metrics                                          | ◐      |
