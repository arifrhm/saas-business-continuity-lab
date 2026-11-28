# Disaster Recovery Runbook

## Emergency Incident Response Workflow

When a production incident occurs (e.g. database host isolation, datacenter outage, or unexpected worker group crash), follow this procedure:

### 1. Identify Incident Severity
- **Level 1 (Worker Outage)**: Check queue depth in RabbitMQ management (`http://localhost:15672`). Transactions will safely buffer in queue without data loss. Restart or scale worker pods.
- **Level 2 (Database Primary Degradation)**: Verify API is failing gracefully with `503 Service Unavailable`. Do not report false success.
- **Level 3 (Catastrophic Infrastructure Failure)**: Execute Disaster Recovery Orchestrator.

### 2. Executing Recovery Orchestrator
Trigger via HTTP API or Executive Dashboard:
```bash
curl -X POST http://localhost:8080/api/v1/recovery/start \
  -H "Content-Type: application/json" \
  -d '{"checkpoint_id": null}'
```

What the orchestrator executes automatically:
1. Isolates primary writes to prevent split-brain.
2. Restores known-good backup checkpoint.
3. Replays durable outbox transactions created after checkpoint.
4. Executes automated reconciliation.
5. Records RTO (measured in seconds) and RPO (guaranteed 0.00s).

### 3. Verification & Sign-off
Run mathematical reconciliation:
```bash
curl -X POST http://localhost:8080/api/v1/reconciliation/run
```
Confirm:
- `missing_transactions == 0`
- `duplicate_transactions == 0`
- `mismatched_transactions == 0`
- All account variances == 0.00.
