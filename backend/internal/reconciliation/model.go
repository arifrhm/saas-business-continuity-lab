package reconciliation

import (
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

type Run struct {
	ID                     uuid.UUID `json:"id"`
	Status                 string    `json:"status"`
	TotalTransactions      int       `json:"total_transactions"`
	MatchedTransactions    int       `json:"matched_transactions"`
	MissingTransactions    int       `json:"missing_transactions"`
	DuplicateTransactions  int       `json:"duplicate_transactions"`
	MismatchedTransactions int       `json:"mismatched_transactions"`
	StartedAt              time.Time `json:"started_at"`
	CompletedAt            *time.Time `json:"completed_at,omitempty"`
	Items                  []Item    `json:"items,omitempty"`
}

type Item struct {
	ID               uuid.UUID              `json:"id"`
	ReconciliationID uuid.UUID              `json:"reconciliation_run_id"`
	TransactionID    *uuid.UUID             `json:"transaction_id,omitempty"`
	DiscrepancyType  string                 `json:"discrepancy_type"`
	ExpectedValue    map[string]interface{} `json:"expected_value"`
	ActualValue      map[string]interface{} `json:"actual_value"`
	ResolutionStatus string                 `json:"resolution_status"`
	CreatedAt        time.Time              `json:"created_at"`
}

type BalanceAudit struct {
	AccountID         uuid.UUID       `json:"account_id"`
	AccountNumber     string          `json:"account_number"`
	Currency          string          `json:"currency"`
	CurrentBalance    decimal.Decimal `json:"current_balance"`
	CalculatedBalance decimal.Decimal `json:"calculated_balance"`
	NetVariance       decimal.Decimal `json:"net_variance"`
	IsReconciled      bool            `json:"is_reconciled"`
}
