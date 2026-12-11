# Incident simulation runbook

Use synthetic data only. For each drill: reproduce, capture request ID and logs, inspect database state, identify root cause, patch, add a regression test, and document prevention.

1. Duplicate settlement: attempt same claim with same/different idempotency key; database UNIQUE constraints and claim row lock must prevent a second payout record.
2. Incorrect premium: recalculate with documented rule version and Decimal arithmetic; compare quote snapshot to product rate.
3. Missing evidence: keep claim in review until required evidence checklist is satisfied (workflow extension).
4. Unauthorized document access: verify claimant ownership and staff role before issuing a signed object URL (provider integration extension).
5. Failed claim workflow: inspect state and audit history; use controlled operator recovery, never blindly retry a financial side effect.
