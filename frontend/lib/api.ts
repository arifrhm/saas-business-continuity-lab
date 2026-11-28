import {
  Account,
  Transaction,
  JournalEntry,
  FailureControl,
  ReconciliationRun,
  BalanceAudit,
  RecoveryRun,
  SystemHealth,
  ScenarioResult,
} from "@/types";

const API_BASE = "/api/v1";

export async function fetchHealth(): Promise<SystemHealth> {
  const res = await fetch(`${API_BASE}/system/health`);
  return res.json();
}

export async function fetchAccounts(): Promise<Account[]> {
  const res = await fetch(`${API_BASE}/accounts`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchTransactions(): Promise<Transaction[]> {
  const res = await fetch(`${API_BASE}/transactions?limit=50`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchTransactionJournal(id: string): Promise<JournalEntry[]> {
  const res = await fetch(`${API_BASE}/transactions/${id}/journal`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchTimeline(): Promise<{
  infrastructure_events: any[];
  journal_entries: JournalEntry[];
}> {
  const res = await fetch(`${API_BASE}/system/timeline`);
  const data = await res.json();
  return {
    infrastructure_events: Array.isArray(data?.infrastructure_events) ? data.infrastructure_events : [],
    journal_entries: Array.isArray(data?.journal_entries) ? data.journal_entries : [],
  };
}

export async function fetchSimulationFailures(): Promise<FailureControl[]> {
  const res = await fetch(`${API_BASE}/simulation/failures`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function toggleFailure(key: string, enabled: boolean, config: Record<string, any> = {}) {
  const res = await fetch(`${API_BASE}/simulation/failures`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key, enabled, config }),
  });
  return res.json();
}

export async function injectDiscrepancy() {
  const res = await fetch(`${API_BASE}/simulation/discrepancy`, { method: "POST" });
  return res.json();
}

export async function runReconciliation(): Promise<ReconciliationRun> {
  const res = await fetch(`${API_BASE}/reconciliation/run`, { method: "POST" });
  return res.json();
}

export async function fetchRecentReconciliations(): Promise<ReconciliationRun[]> {
  const res = await fetch(`${API_BASE}/reconciliation/runs`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchBalanceAudits(): Promise<BalanceAudit[]> {
  const res = await fetch(`${API_BASE}/reconciliation/balance-audits`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function fetchRecoveryRuns(): Promise<RecoveryRun[]> {
  const res = await fetch(`${API_BASE}/recovery/runs`);
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

export async function runScenario(scenario: string): Promise<ScenarioResult> {
  const res = await fetch(`${API_BASE}/demo/scenarios/${scenario}/run`, { method: "POST" });
  return res.json();
}

export async function resetDemo() {
  const res = await fetch(`${API_BASE}/demo/reset`, { method: "POST" });
  return res.json();
}

export async function sendTransfer(req: {
  source_account_id: string;
  destination_account_id: string;
  amount: string;
  currency: string;
  idempotency_key?: string;
}): Promise<Transaction> {
  const res = await fetch(`${API_BASE}/transactions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.error || "Failed sending transfer");
  }
  return res.json();
}
