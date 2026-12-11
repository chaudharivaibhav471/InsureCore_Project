# Database model

Core tables: users, products, quotes, policies, endorsements, renewals, claims, evidence, claim_decisions, appeals, settlements, audit_events.

Important integrity controls:
- Unique policy number and user email.
- Policy effective end must follow effective start.
- Claim duplicate composite uniqueness.
- One decision row per claim in this starter.
- One settlement per claim and globally unique idempotency key.
- Monetary columns use PostgreSQL NUMERIC.
- Claim decision and settlement state changes use explicit transactions and row locks.
