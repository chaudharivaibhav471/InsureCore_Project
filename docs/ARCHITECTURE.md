# Architecture

```mermaid
flowchart LR
  U[Browser] --> W[Next.js App]
  W --> A[Express REST API]
  A --> P[(PostgreSQL)]
  A --> R[(Redis)]
  A --> F[FastAPI Pricing & Analytics]
  A --> S[Sandbox adapters: payments / storage / messaging]
```

## Data ownership
PostgreSQL is authoritative. Express owns all business entities and state transitions. FastAPI is a stateless calculation/analytics service; it does not own policy or claim records. Redis is non-authoritative infrastructure.
