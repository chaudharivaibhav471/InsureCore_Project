# Deployment checklist

1. Provision private PostgreSQL, Redis, API, analytics and web hosting.
2. Configure secrets through host secret management; never commit `.env`.
3. Restrict database network access to API/worker services.
4. Configure CORS to the exact frontend origin and HTTPS everywhere.
5. Set `NEXT_PUBLIC_API_BASE_URL` to the public API URL and rebuild the frontend.
6. Configure object storage with private buckets and short-lived signed URLs before enabling real evidence uploads.
7. Configure payment/email/SMS sandbox adapters and verify webhook signatures before production integration.
8. Enable encrypted backups and perform a restore drill.
9. Configure monitoring, structured logs, alerts, health/readiness checks and incident response.
