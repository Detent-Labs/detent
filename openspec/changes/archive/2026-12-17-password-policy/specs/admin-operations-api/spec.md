# Spec Delta

## MODIFIED Requirements

### Requirement: The operator routes live in their own file

The `/admin/*` handlers SHALL live in `src/http/admin-routes.ts`, separate from
`src/http/routes.ts`, which stays the participant-facing surface. They SHALL
use the same framework-agnostic handler shape (`handleX(...): Promise<HttpResult>`).
They SHALL use the same error-to-status mapping from `src/http/errors.ts`.
The server SHALL dispatch them from `src/http/server.ts` like every other
route. A new error type SHALL join that mapping. No new envelope or CORS
mechanism SHALL exist.

#### Scenario: Errors map through the existing mapping

- **WHEN** an `/admin/*` handler raises `AuthorizationError`
- **THEN** the response is 403 with the same typed error body shape publish
  already produces

#### Scenario: The participant route file gains no admin handler

- **WHEN** a reader opens `src/http/routes.ts`
- **THEN** it contains no `/admin/*` handler

#### Scenario: A policy refusal maps through the same mapping

- **WHEN** an `/admin/*` handler raises the password policy refusal
- **THEN** the response is 422 with type `password-policy` and the `issues`
  list, in the envelope the other issue-bearing refusals use
