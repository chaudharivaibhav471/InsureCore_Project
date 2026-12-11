# InsureCore — Digital Insurance Policy, Underwriting & Claims Platform

Educational full-stack foundation for Project 12. Uses synthetic data only.

## Stack
- Next.js App Router, React, TypeScript, Tailwind CSS
- Node.js / Express REST API, Zod validation, JWT authentication
- PostgreSQL as system of record
- Redis for supporting infrastructure
- Python / FastAPI / Pydantic premium and claims analytics service
- Docker Compose, OpenAPI, Postman, GitHub Actions

## Start (Windows PowerShell)
```powershell
Copy-Item .env.example .env
docker compose up --build -d
docker compose ps
```
Open:
- Web: http://localhost:3030
- API health: http://localhost:4030/health
- API Swagger: http://localhost:4030/docs
- FastAPI docs: http://localhost:8030/docs

Seeded demo users (password for all: `InsureCore123!`):
- policyholder@insurecore.local (policyholder)
- agent@insurecore.local (agent)
- underwriter@insurecore.local (underwriter)
- claims@insurecore.local (claims_officer)
- finance@insurecore.local (finance_officer)
- admin@insurecore.local (administrator)

## Local development without Docker
API: `cd apps/api && npm install && npm run dev`
Web: `cd apps/web && npm install && npm run dev`
Analytics: `cd services/analytics && pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000`

## Tests
```powershell
docker compose exec api npm test
docker compose exec analytics pytest -q
```
Web build/test commands are in `apps/web/package.json`.

## Architecture and ownership
- Next.js is presentation only; all business authorization and validation are enforced in Express.
- Express owns quotes, policies, claims, evidence metadata, decisions, appeals, settlements and audit events.
- PostgreSQL is the authoritative system of record.
- FastAPI provides a bounded premium/eligibility calculation and aggregate analytics service. It does not approve or reject claims.
- Redis is provisioned for cache/job extensions. No production worker is claimed in this foundation.

## Important scope disclosure
This is an educational runnable foundation, not a production insurance platform or legal/compliance certification. Payment, identity verification, object storage and email/SMS are explicitly sandbox adapters/stubs. Use synthetic data only. Configure real secrets, HTTPS, object storage, monitoring, backups and security review before any real deployment.

Some advanced assessment evidence (cloud deployment, restore drills, protected branch settings, external provider credentials, and full browser E2E execution) must be completed in the target environment. Do not represent mocked integrations as live integrations.

### Demo authentication note
The seeded demo accounts use a fixed demo-only password marker checked by the local API. This is strictly for the synthetic assessment environment; replace it with proper password hashes and managed credentials before any non-demo deployment.

## Claim workflow fix (updated build)
- Claim coverage dates are now compared as PostgreSQL `DATE` values (`incident_date BETWEEN effective_from AND effective_to`) instead of converting driver-returned dates to strings in JavaScript. This prevents valid claims from being rejected because of date serialization.
- Policyholder sign-in now loads the account's policies and claims immediately, and selects the first active policy automatically. A saved local demo session is restored after a browser refresh.
- Incident dates are validated as real ISO calendar dates, and duplicate database records return a conflict response instead of an opaque server error.

After replacing the old project folder with this updated folder, run `docker compose up --build -d` to rebuild the API and web containers. Existing database volumes are preserved; do not run `docker compose down -v` unless you intentionally want to erase local demo data.
