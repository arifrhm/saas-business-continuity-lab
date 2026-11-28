# SaaS Business Continuity & Transaction Reliability Lab — Walkthrough Guide

> **Production-Grade Engineering Demonstration for CTOs, Engineering Leaders, and SRE Teams**  
> Repository: [arifrhm/saas-business-continuity-lab](https://github.com/arifrhm/saas-business-continuity-lab)  
> Stack: **Go 1.23 (Net/HTTP & Chi) • PostgreSQL 16 • RabbitMQ 3 • Redis 7 • Next.js 15 App Router • OpenTelemetry • Prometheus • Grafana**

---

## 1. Executive Summary & Proof of Guarantees

This lab demonstrates how a mission-critical SaaS core banking / payment ledger survives harsh infrastructure failures, consumer crashes, network partitions, and duplicate message delivery while maintaining absolute financial consistency:

| Guarantee | Mechanism | Live Test Proof |
| :--- | :--- | :--- |
| **Zero Transaction Loss** | Transactional Outbox Pattern atomically commits events with ledger updates in PostgreSQL | 50/50 transactions safely recovered during worker crash; 0 dropped writes |
| **Zero Duplicate Execution** | Atomic Idempotency keys + `processed_messages` table check | 30/30 duplicate deliveries safely intercepted and suppressed |
| **Resilient Disaster Recovery** | Checkpoint snapshots + durable transactional outbox replay | Measured **RTO < 1.50s** and **RPO = 0.00s** (0 unrecovered events) |
| **Independent Verification** | Mathematical triple-way reconciliation (Accounts ↔ Transactions ↔ Immutable Journal) | Instantly detects out-of-band balance tampering down to 1 cent |

---

## 2. Interactive Walkthrough Video

- **Video Preview (WebM VP9)**: [`docs/assets/walkthrough-demo.webm`](assets/walkthrough-demo.webm)
- **Video Preview (MP4 H.264)**: [`docs/assets/walkthrough-demo.mp4`](assets/walkthrough-demo.mp4)

---

## 3. Step-by-Step Scenario Demonstrations

### Phase 1: Baseline Nominal State & Executive Health

The platform boots with healthy service dependencies (PostgreSQL 16, RabbitMQ 3, Redis 7, Go API cluster, and 4 concurrent background worker threads). Initial seed accounts hold Rp 15,000,000 across Enterprise and Merchant reserves.

![01-executive-overview.png](assets/01-executive-overview.png)

**Key Indicators:**
- **Postgres**: Connected & Healthy with connection pooling (`pgxpool`).
- **RabbitMQ**: Durable exchanges and queues bound with persistent delivery modes.
- **Workers**: 4 active goroutines polling work queues.
- **Reconciliation Status**: 100% synchronized baseline.

---

### Phase 2: Scenario 1 — Worker Crash & Backlog Drain

In this scenario, all asynchronous consumer workers are abruptly terminated while 50 concurrent money transfer requests (`Rp 10,000` each) hit the API gateway.

![02-worker-crash-backlog.png](assets/02-worker-crash-backlog.png)

**What Happened:**
1. **Crash Simulation**: Worker consumption stopped immediately; messages accumulated safely in the durable RabbitMQ broker.
2. **Durability Boundary**: API returned HTTP 201 Created and persisted each transaction intent and transactional outbox event inside an atomic PostgreSQL ACID transaction.
3. **Recovery & Queue Drain**: Workers restarted, processed the backlogged queue in parallel, applied debits/credits with optimistic locking, and verified:
   - **Transactions Issued**: `50 Tx`
   - **Transactions Completed**: `50 Tx`
   - **Pending Backlog**: `0 Tx` (100% drained)
   - **Discrepancies**: `0 (Zero Data Loss)`

---

### Phase 3: Scenario 2 — Duplicate Message Delivery Suppression

In distributed event-driven systems, network retries and RabbitMQ redelivery often result in "at-least-once" delivery where the consumer receives duplicate copies of the same transaction message.

![03-duplicate-delivery-suppressed.png](assets/03-duplicate-delivery-suppressed.png)

**What Happened:**
1. **Duplicate Injection**: 30 financial transfers were published, and each event payload was deliberately published **twice** to RabbitMQ (60 total deliveries).
2. **Idempotency Guard**: Before mutating account balances, the worker atomically queries `processed_messages` inside an isolated transaction.
3. **Suppression Outcome**:
   - **Transactions Issued**: `30 Tx`
   - **Duplicates Blocked**: `30 Tx`
   - **Double Debits / Credits**: `0`
   - **Result**: Exactly 30 balance updates applied; second attempts acknowledged and safely discarded.

---

### Phase 4: Scenario 3 — Disaster Recovery, Snapshot Restore & Replay

This scenario simulates a complete loss of primary infrastructure requiring restoration to an isolated environment from an existing backup snapshot, followed by replaying subsequent durable outbox transactions.

![04-disaster-recovery-reconciliation.png](assets/04-disaster-recovery-reconciliation.png)

**What Happened:**
1. **Checkpoint Capture**: A known-good backup checkpoint snapshot is created.
2. **Post-Checkpoint Operations**: Live transactions continue to be registered in the durable outbox journal.
3. **Failover & Replay**: Standby recovery environment is activated, snapshot restored, and durable outbox events replayed forward to reconcile data.
4. **SLA Measurement**:
   - **RTO (Recovery Time Objective)**: `< 1.50 seconds`
   - **RPO (Recovery Point Objective)**: `0.00 seconds` (zero transaction loss)
   - **Automated Verification**: Reconciliation engine confirms 100% match between restored ledger and replay journal.

---

### Phase 5: Audit Engine — Catching Deliberate Balance Tampering

To demonstrate that the system does not simply trust database rows blindly, an operator can inject an out-of-band balance mutation (simulating a direct unauthorized SQL modification of `+Rp 150,000` on an account).

![05-reconciliation-tampering-detected.png](assets/05-reconciliation-tampering-detected.png)

**What Happened:**
1. **Discrepancy Injected**: `UPDATE accounts SET balance = balance + 150000 WHERE id = ...` without writing to `transaction_journal`.
2. **Automated Audit Execution**: The mathematical reconciliation engine executes:
   $$\text{Current Balance} \stackrel{?}{=} \text{Initial Balance} + \sum \text{Credits} - \sum \text{Debits}$$
3. **Detection Outcome**:
   - Status: **`DISCREPANCY_DETECTED`**
   - Alert: Account `ACC-10001` flagged with mismatch (`Expected: Rp 8,500,000`, `Actual: Rp 8,650,000`).
   - Audit Trail: Discrepancy logged immutably in `reconciliation_items` for security and compliance audit.

---

### Phase 6: Full Architecture & Unified Dashboard

The full dashboard provides real-time transaction tracking, interactive transfer dispatch, chaos engineering injection switches, live journal inspection, and Prometheus/Grafana observability links.

![06-full-dashboard.png](assets/06-full-dashboard.png)

---

## 4. How to Run Locally

```bash
# 1. Clone repository
git clone https://github.com/arifrhm/saas-business-continuity-lab.git
cd saas-business-continuity-lab

# 2. Launch full Docker Compose stack
docker compose up -d

# 3. Open browser
open http://localhost:3000
```

### Direct Service Ports
- **Next.js Dashboard**: [http://localhost:3000](http://localhost:3000)
- **Go API Server**: [http://localhost:8080](http://localhost:8080)
- **RabbitMQ Management**: [http://localhost:15672](http://localhost:15672) (guest / guest)
- **Prometheus Metrics**: [http://localhost:9090](http://localhost:9090)
- **Grafana Monitoring**: [http://localhost:3005](http://localhost:3005) (admin / admin)
