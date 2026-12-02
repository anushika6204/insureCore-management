# Assessment evidence matrix

| Assessment | Implementation evidence |
|---|---|
| 01 Frontend | Next.js role portal, responsive navigation, login and states |
| 02 Backend APIs | Express quote, policy, claim, settlement, audit routes |
| 03 Database | PostgreSQL migration, constraints, indexes, transactions |
| 04 Access security | JWT, RBAC, record ownership, bcrypt, audit events |
| 05 Premium engine | FastAPI Decimal engine and versioned rules |
| 06 Analytics | FastAPI volume, processing-time and anomaly reports |
| 07 Workflow | Claim transitions, appeals, settlement and idempotency |
| 08 Integrations | Interfaces are represented as sandbox-safe stubs; real external providers are not committed |
| 09 Docker | Compose services, Dockerfiles and health/readiness checks |
| 10 Governance | CI workflow and protected-rule documentation target |
| 11 CI/CD | GitHub Actions build and test workflow |
| 12 Testing | Validation, auth, boundary and failure tests |
| 13 API docs | OpenAPI available from FastAPI and route contracts in Express |
| 14 Deployment | Deployment and HTTPS/backup runbook |
| 15 Incidents | Runbook and duplicate/eligibility regression patterns |

Payment, object storage, identity verification, email/SMS, and hosted deployment integrations require real sandbox credentials and are intentionally identified as provider stubs when not configured.
