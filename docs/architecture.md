# Architecture

## Service boundaries

- **Next.js web** owns presentation and browser interaction.
- **Express API** owns users, quotes, policies, claims, settlements, audit history, and PostgreSQL transactions.
- **FastAPI service** owns versioned premium calculations and decision-support claim analytics. It does not make real underwriting decisions.
- **PostgreSQL** is the only system of record for insurance data.
- **Redis** is reserved for caching and BullMQ-style asynchronous work.

## Core journey

1. Browser sends a validated request to the Express API.
2. JWT middleware authenticates and RBAC middleware authorizes the role.
3. Express validates the payload with Zod and uses PostgreSQL transactions for state-changing operations.
4. Claims and settlements use idempotency keys and row locks to prevent duplicate effects.
5. Audit events record actor, before/after state, action, and request ID.

## Concurrency and integrity

PostgreSQL row locks prevent concurrent claim/settlement mutations. Unique constraints protect duplicate settlement keys and claim submissions. Optimistic `version` fields are retained for future versioned update checks. Rating rule versions are stored with quotes.
