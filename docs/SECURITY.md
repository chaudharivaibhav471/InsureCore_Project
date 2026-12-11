# Security notes

- Synthetic data only; never use real policyholder or identity documents.
- JWT secret is a local placeholder in Compose; replace it with a high-entropy secret outside source control.
- API validates request bodies server-side and applies role checks.
- Database is not exposed to the public internet by this Compose setup; local port mapping is for development only.
- Evidence endpoint stores metadata only. No real file upload or secure object download is implemented.
- Settlement is a sandbox database record, not a real payment.
- Production requires HTTPS, refresh-token rotation/revocation, secret manager, rate-limit tuning, signed webhooks, malware scanning, object-store access control, backups, restore tests, monitoring, and security/legal review.
