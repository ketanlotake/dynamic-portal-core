# portal-backend (sample)

Spring Boot 3.5, Java 21. In-memory storage; for demonstration, not production data.

```bash
mvn spring-boot:run            # http://localhost:8080   (or: pnpm backend from the repo root)
```

Environment: `BACKEND_API_KEY` (default `local-dev-key`, must match the portal), `PORT` (8080),
`PORTAL_TIME_ZONE` (business dates, default `Asia/Tokyo`, must match the portal).

| Endpoint                         | Body / params                                                       | Returns                                                      |
| -------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------ |
| `POST /api/v1/instances`         | `{ tenant, product, data, results, screen, history, finalScreen? }` | instance                                                     |
| `GET /api/v1/instances/{id}`     |                                                                     | instance                                                     |
| `PUT /api/v1/instances/{id}`     | `{ data, results, screen, history, version, finalScreen? }`         | instance (409 if `version` is stale or the work is finished) |
| `POST /api/v1/operations/{name}` | `{ tenant, product, data, key }`                                    | `{ values }`                                                 |
| `GET /api/v1/lookups/{name}`     | `tenant`, `product`, declared params                                | `{ options: [{ value, label }] }`                            |
| `GET /actuator/health`           |                                                                     | status                                                       |

All `/api/**` calls need `X-Api-Key`. Errors are `application/problem+json`.

## Packages

```
common/        API key + correlation id filters, problem+json errors
instance/      Instance record, repository (in-memory), controller
operation/     Operation interface, request, controller (dispatch by name)
lookup/        Lookup interface, controller, sample reference data
illustration/  premium pricing per product, illustration operations
```

## Add backend logic

- **Operation**: a bean of type `Operation`; its bean name is its name, e.g. `@Bean("quote.save")`.
  Screens use it as an action's `"operation"` or an effect's `{ "call": … }`.
  One that must happen only once (e.g. issue a number) gives the same answer for the same `key`: the portal
  sends the same key when a request is repeated on the same saved work (two tabs, a retry after a late answer).
- **Lookup**: a bean of type `Lookup`, named the same way; screens use `"optionsFrom": { "lookup": "<name>" }`.
- **Product pricing**: a bean implementing `ProductPricing` for the product id.
- **Storage**: replace `InMemoryInstanceRepository` with a JPA/JDBC `InstanceRepository`.
