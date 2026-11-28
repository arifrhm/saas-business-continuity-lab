# System Assumptions & Boundaries

## Durability Boundaries & Assumptions

1. **Database Crash-Durability**:
   We assume PostgreSQL `fsync` is enabled and write-ahead logs (WAL) are flushed to durable storage before transaction commit acknowledgment.

2. **Network Partitions**:
   Redis is used as an optional in-flight concurrency lock. Durability does NOT depend on Redis; if Redis fails, PostgreSQL transactions and unique constraints remain the authoritative source of truth.

3. **Disaster Recovery Scope**:
   The lab simulates application and infrastructure-level business continuity. It does not replace full cryptographic forensic analysis in real-world malware scenarios.

4. **Zero RPO Boundary**:
   Zero RPO guarantee holds for all transactions that have received HTTP 200/202 acknowledgment (i.e. atomic outbox event committed). Unacknowledged in-flight HTTP requests cut off during network failure are rejected gracefully with standard retry directives.
