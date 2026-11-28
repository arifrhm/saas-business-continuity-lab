export interface Account {
  id: string;
  account_number: string;
  currency: string;
  balance: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface Transaction {
  id: string;
  idempotency_key: string;
  source_account_id: string;
  destination_account_id: string;
  amount: string;
  currency: string;
  status: "CREATED" | "PENDING" | "PROCESSING" | "COMPLETED" | "FAILED" | "RETRYING" | "DEAD_LETTERED" | "CANCELLED";
  failure_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface JournalEntry {
  id: number;
  transaction_id: string;
  event_type: string;
  previous_state?: string;
  new_state: string;
  metadata: Record<string, any>;
  created_at: string;
}

export interface InfrastructureEvent {
  id: string;
  component: string;
  event_type: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  description: string;
  created_at: string;
}

export interface FailureControl {
  key: string;
  enabled: boolean;
  config: Record<string, any>;
  updated_at: string;
}

export interface ReconciliationRun {
  id: string;
  status: string;
  total_transactions: number;
  matched_transactions: number;
  missing_transactions: number;
  duplicate_transactions: number;
  mismatched_transactions: number;
  started_at: string;
  completed_at?: string;
  items?: ReconciliationItem[];
}

export interface ReconciliationItem {
  id: string;
  reconciliation_run_id: string;
  transaction_id?: string;
  discrepancy_type: string;
  expected_value: Record<string, any>;
  actual_value: Record<string, any>;
  resolution_status: string;
  created_at: string;
}

export interface BalanceAudit {
  account_id: string;
  account_number: string;
  currency: string;
  current_balance: string;
  calculated_balance: string;
  net_variance: string;
  is_reconciled: boolean;
}

export interface RecoveryRun {
  id: string;
  recovery_type: string;
  status: string;
  started_at: string;
  completed_at?: string;
  rto_seconds: string;
  rpo_seconds: string;
  metadata: Record<string, any>;
}

export interface SystemHealth {
  status: string;
  timestamp: string;
  version: string;
  database: string;
  redis: string;
  rabbitmq: string;
  worker_mode: string;
}

export interface ScenarioResult {
  scenario_name: string;
  duration_seconds: number;
  transactions_issued: number;
  completed_transactions?: number;
  pending_transactions?: number;
  duplicates_blocked?: number;
  reconciliation?: ReconciliationRun;
  recovery_result?: RecoveryRun;
  details: Record<string, any>;
}
