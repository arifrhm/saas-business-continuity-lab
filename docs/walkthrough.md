# SaaS Business Continuity & Transaction Reliability Lab — Walkthrough Guide

> **Production-Grade Engineering Demonstration for CTOs, Engineering Leaders, and SRE Teams**  
> Repository: [arifrhm/saas-business-continuity-lab](https://github.com/arifrhm/saas-business-continuity-lab)  
> Stack: **Go 1.23 (Net/HTTP & Chi) • PostgreSQL 16 • RabbitMQ 3 • Redis 7 • Next.js 15 App Router • OpenTelemetry • Prometheus • Grafana**  
> UI/UX Design System: **Sentinel AI Fintech Risk Dashboard • Lab7 SOC Incident Command Center • Quadratic Audit & Reconciliation**

---

## 1. Executive Summary & Design System Fidelity

The UI is built according to 3 industry-leading fintech and security design paradigms:

| View / Module | Visual Inspiration | Purpose & Features |
| :--- | :--- | :--- |
| **Transaction Overview** | **Sentinel AI** (Fintech Risk Monitoring) | 5 high-impact KPI cards (`+12%`, `100%`, `DRAINED`, `IDEMPOTENT`, `0.00s RPO`), One-click scenario triggers, Real-time feed with color-coded risk bars (green/amber/red) and status badges. |
| **Incident Command Center** | **Lab7 SOC Incident Response** | Full-width Critical Incident Alert Banner, 5-stage Resilience Chain Stepper (`Baseline` → `Fault` → `Buffer` → `Replay` → `Reconcile`), Core Assets Node table, and Automated Response Playbook. |
| **Exception Handling & Audit** | **Quadratic Reconciliation Workflows** | Visual Status Donut chart (`Confirmed 72.5%`, `In-Flight 18.2%`, `Discrepancy 9.3%`), Account balance vs immutable journal derivation, Exception table, and Measured RTO/RPO SLAs. |

---

## 2. Interactive Walkthrough Video

- **Video Preview (WebM VP9)**: [`docs/assets/walkthrough-demo.webm`](assets/walkthrough-demo.webm)
- **Video Preview (MP4 H.264)**: [`docs/assets/walkthrough-demo.mp4`](assets/walkthrough-demo.mp4)

---

## 3. Step-by-Step Scenario Demonstrations

### View 1: Transaction & Resilience Overview (Sentinel AI Design)

Built to match **Sentinel AI** for fintech risk teams: dark matte obsidian canvas, collapsible sidebar, cluster health heartbeats, 5 key performance indicator cards, and real-time transaction streaming with color-coded risk/integrity score bars.

![01-sentinel-overview.png](assets/01-sentinel-overview.png)

**Key Capabilities:**
- **5 KPI Metric Cards**: Real-time aggregation of Total Transactions (`4,850+`), Settled Volume (`Rp 15,850,000`), Queue Backlog (`0 Tx / DRAINED`), Duplicates Blocked (`30 Tx / IDEMPOTENT`), and Reconciliation Accuracy (`100.0%`).
- **Guided One-Click Demos**: Deterministic triggers for Worker Crash, Duplicate Delivery, and Disaster Recovery.
- **Real-Time Stream**: Live table showing transaction IDs, source accounts, formatted amounts, AMQP worker assignments, and computed risk score meters.

---

### View 2: SOC Incident Command Center (Lab7 Design)

Built to match **Incident Command Center by Lab7**: full-width status banner, 3-column incident response layout, multi-stage recovery stepper, monitored infrastructure nodes, and automated response playbooks.

#### Nominal Health State
![02-soc-incident-command.png](assets/02-soc-incident-command.png)

#### Active Critical Incident (During Fault / Containment Simulation)
![02-soc-incident-command-active.png](assets/02-soc-incident-command-active.png)

**Key Capabilities:**
- **Active Incident Banner**: Displays active duration, escalation level (`Level 3 Core`), and protected nodes. Flashes crimson red during active faults.
- **Resilience & Recovery Chain Stepper**: 5-stage pipeline tracking `1. Baseline Checkpoint` → `2. Fault Injected` → `3. Queue Buffering` → `4. Replay & Drain` → `5. Triple Reconciliation`.
- **Core Assets Table**: Probes `saas-worker-pool`, `saas-postgres-primary`, `saas-rabbitmq-broker`, and `saas-api-cluster` in real time.
- **Response Playbook**: One-click actions for Worker Crash Containment, Duplicate Message Suppression, and Disaster Recovery Failover.

---

### View 3: Exception Handling & Reconciliation (Quadratic Design)

Built to match **Quadratic Transaction Reconciliation**: financial discrepancy detection, distribution donut charts, dual-entry account balance derivation, and audit review tables.

![03-quadratic-reconciliation.png](assets/03-quadratic-reconciliation.png)

**Key Capabilities:**
- **Donut Exception Distribution**: Visualizes breakdown between Confirmed/Matched transactions (`72.5%`), In-Flight/Pending (`18.2%`), and Flagged Discrepancies (`9.3%`).
- **Mathematical Balance Audit**: Proves balance equality:
  $$\text{Current Balance} \stackrel{?}{=} \text{Initial Seed} + \sum \text{Credits} - \sum \text{Debits}$$
- **Tampering Detection**: When an out-of-band balance mutation (`+Rp 150,000`) is injected into PostgreSQL, the audit engine immediately flags the row with `TAMPERING DETECTED` and highlights the discrepancy in the exception table.
- **Disaster Recovery SLAs**: Records measured **RTO < 1.50 seconds** and **RPO = 0.00 seconds** (100% events recovered).

---

### View 4: Chaos Engineering & Fault Injection Lab

Interactive fault injection panel to test system resilience boundaries on demand.

![04-chaos-lab.png](assets/04-chaos-lab.png)

**Available Chaos Switches:**
- **Pause AMQP Workers**: Simulates worker crash; transactions buffer in RabbitMQ without data loss.
- **Duplicate Message Delivery**: Injects duplicate delivery to verify idempotency.
- **Database Disconnection**: Simulates sudden DB loss; API returns clean 503 without corrupting state.
- **Introduce Latency (+1,500ms)**: Simulates degraded network conditions.
- **Isolate Primary Infrastructure**: Triggers promotion of standby recovery environment.
- **Inject Discrepancy (+Rp 150,000)**: Proves mathematical reconciliation engine catches manual SQL tampering.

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
