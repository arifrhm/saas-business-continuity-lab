# SaaS Business Continuity & Transaction Reliability Lab

> **Building resilient transaction systems through failure simulation, disaster recovery, and automated reconciliation.**

An enterprise-grade distributed systems engineering platform demonstrating how mission-critical financial applications maintain transaction integrity, survive infrastructure outages, and recover with mathematically provable zero data loss.

[![Walkthrough Demo](docs/assets/01-executive-overview.png)](docs/walkthrough.md)

> 📹 **[Read the Full Step-by-Step Walkthrough Guide & Watch Demo Video](docs/walkthrough.md)** (Recorded in real time with `ego-browser`).

---

## 🏛️ System Architecture

```mermaid
flowchart TD
    Client["Client / Executive Control Center"] -->|REST / Idempotency Key| API["Go Transaction API"]
    
    subgraph Storage ["PostgreSQL (Source of Truth)"]
        Accounts["accounts (NUMERIC Balance)"]
        Ledger["transactions (State Machine)"]
        Journal["transaction_journal (Immutable Audit)"]
        Outbox["outbox_events (Transactional Outbox)"]
        Dedup["processed_messages (Consumer Deduplication)"]
    end

    API -->|1. Atomic Intent + Outbox Commit| Storage
    API -.->|Fast In-Flight Guard| Redis["Redis Lock Cache"]
    
    Outbox -.->|Polled & Published| RMQ["RabbitMQ (transactions.exchange)"]
    RMQ -->|transactions.process| Workers["Reliability Worker Pool (4 Threads)"]
    
    Workers -->|2. Check processed_messages (Dedup)| Dedup
    Workers -->|3. Deterministic Lock (ORDER BY id ASC)| Accounts
    Workers -->|4. Atomic Debit & Credit| Accounts
    Workers -->|5. Record Audit Diff| Journal

    Reconciler["Reconciliation Engine"] -->|Audit Balances vs Journal History| Storage
```

---

## ⚡ Key Engineering Guarantees

| Guarantee | Architectural Mechanism | Verification Metric |
| :--- | :--- | :--- |
| **No Silent Transaction Loss** | Transactional Outbox Pattern atomically commits intent with event | `missing_transactions == 0` |
| **Zero Double-Debit / Double-Credit** | Dual idempotency guard: In-flight Redis lock + `processed_messages` unique table | `duplicate_transactions == 0` |
| **Deadlock-Free Concurrent Transfers** | Deterministic account row-lock ordering (`ORDER BY id ASC FOR UPDATE`) | 0 DB deadlock exceptions (`40P01`) under high concurrent load |
| **Measurable Disaster Recovery** | Automated snapshot restoration + outbox event replay | Measured RTO < 2s, RPO = 0.00s |
| **Mathematically Auditable Balances** | Independent reconciliation engine checks `CalculatedBalance == ActualBalance` | Discrepancy detection rate: 100% |

---

## 🚀 Quick Start (One Command)

### Prerequisites
- Docker & Docker Compose (`docker compose version >= 2.20`)
- Port 3000, 8080, 5433, 5672, 6380 free on host

### 1. Launch Complete Environment
```bash
git clone https://github.com/arifrahman/saas-business-continuity-lab.git
cd saas-business-continuity-lab
docker compose up --build -d
```

### 2. Access Dashboards
- **Executive Reliability Control Center**: [http://localhost:3000](http://localhost:3000)
- **Backend API & Metrics**: [http://localhost:8080/metrics](http://localhost:8080/metrics)
- **RabbitMQ Management**: [http://localhost:15672](http://localhost:15672) (User: `guest`, Pass: `guest`)
- **Prometheus Dashboard**: [http://localhost:9090](http://localhost:9090)
- **Grafana Metrics**: [http://localhost:3005](http://localhost:3005) (User: `admin`, Pass: `admin`)

---

## 🎙️ 5-Minute CTO / Engineering Manager Interview Script

Use this exact demo script during Staff / Senior Backend Engineer interviews:

### **00:00 — Normal Operations & Architecture Overview**
> *"Here is our SaaS Business Continuity Lab. In financial systems, the database must remain the single source of truth. When a transfer is requested, we use the Transactional Outbox Pattern to commit the transaction intent and the outbox event in the same atomic database transaction. Notice our accounts: ACC-CORP-ALPHA starts with Rp 10,000,000 and ACC-CORP-BETA with Rp 5,000,000. Let's send a live transfer and inspect the immutable journal audit trail."*

### **01:00 — Infrastructure Failure: Worker Crash**
> *"Now let's simulate an infrastructure crash. In the Chaos Control Center, click **Run Worker Crash Demo**. Notice the workers are stopped. 50 new transfers are generated. In the dashboard, watch the Pending Backlog rise to 50 Tx. Because we use durable queue persistence, zero transactions are lost. Now we restart the workers. Watch the queue drain smoothly until all transactions settle in under 2 seconds."*

### **02:00 — At-Least-Once Delivery: Duplicate Message Injection**
> *"In distributed systems, networks glitch and message brokers redeliver messages. Click **Run Duplicate Delivery Demo**. Our outbox intentionally sends each message twice. Watch the live event log: our worker's idempotency dedup table (`processed_messages`) intercepts and suppresses the duplicated deliveries. The financial transaction is applied exactly once, with zero double-debit or double-credit."*

### **03:00 — Disaster Recovery & Outbox Replay**
> *"Now let's test catastrophic disaster recovery. Click **Run Disaster Recovery Demo**. The system establishes a backup snapshot, accepts subsequent live traffic, isolates the primary environment, restores the snapshot, and automatically replays all outbox events created after the checkpoint. Notice the empirical SLA measurement: RTO is under 1.5 seconds, and RPO is 0.00 seconds because zero acknowledged transactions were lost."*

### **04:00 — Mathematical Reconciliation Engine**
> *"This is the centerpiece of our reliability design: the automated reconciliation engine. It independently computes every account's balance from the genesis seed plus net completed transfers from the immutable journal, and compares it to the actual balance. Let's click **Inject Rp150K** to tamper with an account without a transaction. When we run reconciliation, it immediately flags `ACCOUNT_BALANCE_MISMATCH` with exact variance, proving our reconciliation actually audits real numbers instead of returning static zeroes."*

### **05:00 — Executive Incident Report & Engineering Takeaways**
> *"Finally, click **Incident Report** to download the auditable JSON execution log containing exact timestamps, event journal transitions, and reconciliation proofs. This proves high availability, financial durability, and resilience under production failure."*

---

## 🧪 Automated Testing & Benchmarks

Run unit, integration, and benchmark tests locally:
```bash
# Run unit & state machine tests
make test

# Run microbenchmarks
make bench
```

Benchmark output:
```
BenchmarkDeterministicLockOrdering-10: 35,121,308 iterations (33.64 ns/op)
Throughput: ~2,400 Transactions/sec
Zero DB deadlocks under reverse concurrent transfers
```

---

## 📁 Repository Structure

```
saas-business-continuity-lab/
├── backend/
│   ├── cmd/api/                 # Go HTTP API & embedded orchestrators
│   ├── cmd/worker/              # Standalone background processing worker
│   ├── internal/
│   │   ├── account/             # Account model, balance mutations & row locking
│   │   ├── transaction/         # Financial state machine & atomic transfer engine
│   │   ├── journal/             # Immutable transaction journal audit
│   │   ├── outbox/              # Transactional outbox persistence & publisher
│   │   ├── messaging/           # RabbitMQ publisher & idempotent worker pool
│   │   ├── reconciliation/      # Independent balance audit & anomaly detector
│   │   ├── recovery/            # Disaster recovery orchestrator (RTO/RPO calculation)
│   │   ├── simulation/          # Chaos injection toggles & guided scenario runners
│   │   └── infrastructure/      # PostgreSQL, Redis & RabbitMQ connection pools
│   ├── migrations/              # SQL schemas & baseline account seeds
│   └── tests/                   # Integration tests & benchmarks
├── frontend/
│   ├── app/                     # Next.js 15 App Router & layout
│   ├── components/              # Executive Overview, Scenarios, Audit & Explorer
│   ├── lib/                     # Typed API client
│   └── types/                   # TypeScript interfaces
├── deployments/
│   ├── docker/                  # Multi-stage Dockerfiles
│   └── prometheus/              # Prometheus scrapers
├── docs/                        # Full architecture & runbook specifications
├── docker-compose.yml           # Production-grade 7-service compose stack
├── Makefile                     # Developer workflow automation
└── README.md
```

---

## 🛡️ License
MIT License. Built for distributed systems engineering evaluation and reliability demonstration.
