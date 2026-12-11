# Assessment mapping (15 mandatory assessments)

| # | Assessment | Included foundation/evidence | Remaining environment or extension work |
|---|---|---|---|
| 01 | Insurance frontend | Next.js portal, products, login and quote UI | Expand role-specific screens and accessibility/E2E evidence |
| 02 | Backend APIs | Auth, products, quotes, policy issue, claims, evidence metadata, decisions, appeals, settlements, reports | Add complete renewal/endorsement APIs and broader pagination/filtering |
| 03 | Database | PostgreSQL schema, constraints, indexes, migrations seed SQL | Review query plans and add migration runner/versioning |
| 04 | Access security | JWT, role gates, claimant-scoped policy/claim reads, evidence ownership | Refresh/revocation, fine-grained document download policy, security review |
| 05 | Premium engine | Decimal FastAPI calculation, explicit rule version | Expand configurable rating tables, deductible/coverage rules and benchmark evidence |
| 06 | Claims analytics | FastAPI volume/status/processing aggregates and human-review indicators | Connect secured production dataset adapter and richer reports |
| 07 | Claims workflow | Submission, decision, appeal, settlement state checks | Review assignment, completeness workflow and controlled job recovery |
| 08 | Integrations | Explicit sandbox/metadata-only integration boundary | Real sandbox provider credentials, signed webhooks, object storage and email/SMS |
| 09 | Docker stack | Docker Compose for web, API, PostgreSQL, Redis and analytics | Add dedicated worker, readiness probes and production secrets management |
| 10 | Git governance | GitHub Actions CI starter and docs | Configure branch protection, PR reviews, release tags and migration approval |
| 11 | CI/CD | GitHub Actions test workflow | Add security scanning, image publishing, staging and approval-controlled release |
| 12 | Policy/claims tests | API test starter, DB constraints for duplicate claim/settlement | Add full concurrency, expiry, coverage and document authorization integration tests |
| 13 | API docs | Express Swagger UI endpoint placeholder + Postman collection | Keep full OpenAPI spec synchronized with every endpoint |
| 14 | Deployment | Containerized services and deployment runbook | Cloud host, HTTPS, restricted DB, encrypted backups and restore drill |
| 15 | Incident simulation | Incident playbook and audit events | Execute controlled drills, capture logs, fix and regression evidence |

A feature marked as extension work is not claimed as completed. This map is intended to make scope and remaining evidence transparent.
