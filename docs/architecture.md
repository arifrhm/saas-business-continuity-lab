# Distributed Architecture Specification

## 1. Overview & Guarantees

The **SaaS Business Continuity & Transaction Reliability Lab** is engineered to maintain transaction integrity, survive infrastructure crashes, and provide measurable disaster recovery with mathematical reconciliation.

```
+-------------------------------------------------------------------------+
|                              Next.js Frontend                           |
|      (Executive Control Center / One-Click Chaos Scenarios)             |
+------------------------------------+------------------------------------+
                                     | REST / JSON
                                     v
+------------------------------------+------------------------------------+
|                         Go Transaction API                              |
|           (Idempotency Guard / Atomic Intent + Outbox Enqueue)           |
+-----------------+-----------------------------------+-------------------+
                  |                                   |
                  v                                   v
        +---------+---------+               +---------+---------+
        |   Redis Cache     |               |    PostgreSQL     |
        |  (Fast In-flight  |               | (Source of Truth: |
        |  Lock Guard)      |               |  Outbox, Ledger,  |
        +-------------------+               |  Immutable Audit) |
                                            +---------+---------+
                                                      ^
                                                      | Transactional Outbox
                                                      v
+-----------------------------------------------------+-------------------+
|                        RabbitMQ Broker Cluster                          |
|         (transactions.exchange -> transactions.process -> DLQ)         |
+------------------------------------+------------------------------------+
                                     | Durable AMQP Delivery
                                     v
+------------------------------------+------------------------------------+
|                      Reliability Worker Pool                            |
|    - Message Deduplication (`processed_messages` Check)                 |
|    - Deterministic Row-Locking (`ORDER BY id FOR UPDATE`)               |
|    - Atomic Balance Mutation & Immutable Journal Audit Entry            |
+------------------------------------+------------------------------------+
                                     |
                                     v
+------------------------------------+------------------------------------+
|                    Automated Reconciliation Engine                      |
|       Calculates Net Transaction Ledger vs Actual Account Balances       |
|            Catches Missing, Duplicate, or Mismatched Balances           |
+-------------------------------------------------------------------------+
```

## 2. Durability Boundaries

1. **Transactional Outbox Pattern**:
   When an API request arrives, the transaction intent and the outbox event are persisted inside the **exact same PostgreSQL transaction (`pgx.Tx`)**. If the server crashes at this point, the outbox record is already durable on disk.

2. **Durable Asynchronous Messaging**:
   A dedicated poller reads unpublished outbox events and pushes them to RabbitMQ (`amqp.Persistent` delivery mode).

3. **Consumer Idempotency**:
   Workers check `processed_messages` before taking any balance action. Even if RabbitMQ delivers the same message multiple times (e.g., during network splits or forced duplicate injection), the consumer acknowledges and drops duplicates with zero double-debit or double-credit.

4. **Deterministic Account Locking**:
   To avoid database deadlock (PostgreSQL error `40P01`), account row locks are acquired in strictly ordered UUID sequence (`WHERE id IN ($1, $2) ORDER BY id ASC FOR UPDATE`).
