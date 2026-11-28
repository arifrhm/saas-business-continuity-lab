# Failure Scenarios & Resilience Proofs

| Scenario | Injected Failure | System Defense | Observed Outcome |
| :--- | :--- | :--- | :--- |
| **Worker Crash** | All consumers paused/killed during active load | Message broker buffers pending messages; Outbox holds state in PostgreSQL | Pending backlog accumulates without data loss. Once worker restarts, queue drains and all transactions settle. |
| **Duplicate Delivery** | Identical message published 2x or 3x via RabbitMQ | Consumer checks `processed_messages` uniqueness table before executing | Only the first delivery applies balance mutation. Subsequent deliveries are acknowledged and discarded. Zero double debits. |
| **Database Disconnection** | Simulated DB connectivity drop (`db_outage_simulated`) | API returns `503 Service Unavailable`; No false 200 OK | Clients receive explicit failure; no unacknowledged ghost transactions in database. |
| **Primary Isolation & DR** | Primary infrastructure writes locked (`primary_isolated`) | DR Orchestrator restores backup snapshot, replays subsequent outbox events, runs reconciliation | System recovers fully. Measured RTO < 2s, RPO = 0.00s. Zero data loss. |
| **Deliberate Tampering** | Balance manually altered via `POST /api/v1/simulation/discrepancy` | Automated Reconciliation Engine recalculates ledger vs balance | Instantly flagged as `ACCOUNT_BALANCE_MISMATCH` with exact variance amount. |
