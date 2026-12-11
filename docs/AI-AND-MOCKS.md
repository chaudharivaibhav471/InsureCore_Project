# Integration and mock disclosure

- Premium calculation and aggregate claims analytics are implemented in FastAPI.
- Claims analytics returns review indicators only. It does not make automated underwriting decisions.
- Settlement writes a sandbox record to PostgreSQL. No payment network is contacted.
- Evidence API stores metadata only; no file bytes are uploaded.
- Identity verification, email/SMS, external object storage, maps and provider webhook integrations are not live in this starter.
- Redis is provisioned but a production-grade background worker is not included.
