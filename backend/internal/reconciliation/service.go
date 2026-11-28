package reconciliation

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/transaction"
	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

type Service struct {
	db *infrastructure.DB
}

func NewService(db *infrastructure.DB) *Service {
	return &Service{db: db}
}

func (s *Service) RunReconciliation(ctx context.Context) (*Run, error) {
	startTime := time.Now().UTC()
	runID := uuid.New()

	run := &Run{
		ID:        runID,
		Status:    "IN_PROGRESS",
		StartedAt: startTime,
	}

	// 1. Insert initial run record
	_, err := s.db.Pool.Exec(ctx, `
		INSERT INTO reconciliation_runs (id, status, started_at)
		VALUES ($1, $2, $3)
	`, run.ID, run.Status, run.StartedAt)
	if err != nil {
		return nil, fmt.Errorf("failed creating reconciliation run: %w", err)
	}

	var items []Item

	// 2. Query all transactions
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, idempotency_key, source_account_id, destination_account_id, amount, currency, status, created_at
		FROM transactions
	`)
	if err != nil {
		return nil, fmt.Errorf("failed fetching transactions for reconciliation: %w", err)
	}
	defer rows.Close()

	type TxRecord struct {
		ID                   uuid.UUID
		IdempotencyKey       string
		SourceAccountID      uuid.UUID
		DestinationAccountID uuid.UUID
		Amount               decimal.Decimal
		Currency             string
		Status               string
		CreatedAt            time.Time
	}

	var allTxs []TxRecord
	for rows.Next() {
		var t TxRecord
		if err := rows.Scan(
			&t.ID,
			&t.IdempotencyKey,
			&t.SourceAccountID,
			&t.DestinationAccountID,
			&t.Amount,
			&t.Currency,
			&t.Status,
			&t.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("error scanning tx record: %w", err)
		}
		allTxs = append(allTxs, t)
	}

	run.TotalTransactions = len(allTxs)

	// 3. Reconcile each transaction against immutable journal
	for _, tx := range allTxs {
		// Count journal events for this transaction
		journalRows, err := s.db.Pool.Query(ctx, `
			SELECT event_type, previous_state, new_state, created_at
			FROM transaction_journal
			WHERE transaction_id = $1
			ORDER BY id ASC
		`, tx.ID)
		if err != nil {
			continue
		}

		var eventCount int
		var balanceTransferredCount int
		var prevSt *string
		var stateViolation bool

		for journalRows.Next() {
			var eventType, newState string
			var prevState *string
			var createdAt time.Time
			_ = journalRows.Scan(&eventType, &prevState, &newState, &createdAt)
			eventCount++

			if eventType == "BALANCE_TRANSFERRED" {
				balanceTransferredCount++
			}

			if prevSt != nil && !transaction.CanTransition(*prevSt, newState) {
				stateViolation = true
			}
			stCopy := newState
			prevSt = &stCopy
		}
		journalRows.Close()

		// Discrepancy checks:
		if tx.Status == transaction.StatusCompleted {
			if balanceTransferredCount == 0 {
				run.MissingTransactions++
				items = append(items, Item{
					ID:               uuid.New(),
					ReconciliationID: run.ID,
					TransactionID:    &tx.ID,
					DiscrepancyType:  "MISSING_BALANCE_JOURNAL",
					ExpectedValue:    map[string]interface{}{"event": "BALANCE_TRANSFERRED", "count": 1},
					ActualValue:      map[string]interface{}{"count": 0, "status": tx.Status},
					ResolutionStatus: "UNRESOLVED",
				})
			} else if balanceTransferredCount > 1 {
				run.DuplicateTransactions++
				items = append(items, Item{
					ID:               uuid.New(),
					ReconciliationID: run.ID,
					TransactionID:    &tx.ID,
					DiscrepancyType:  "DUPLICATE_APPLICATION_DETECTED",
					ExpectedValue:    map[string]interface{}{"balance_transferred_count": 1},
					ActualValue:      map[string]interface{}{"balance_transferred_count": balanceTransferredCount},
					ResolutionStatus: "UNRESOLVED",
				})
			} else {
				run.MatchedTransactions++
			}
		} else if tx.Status == transaction.StatusPending || tx.Status == transaction.StatusProcessing {
			// In-flight or pending backlog
			run.MatchedTransactions++
		} else {
			// Failed, cancelled, etc.
			run.MatchedTransactions++
		}

		if stateViolation {
			run.MismatchedTransactions++
			items = append(items, Item{
				ID:               uuid.New(),
				ReconciliationID: run.ID,
				TransactionID:    &tx.ID,
				DiscrepancyType:  "INVALID_STATE_TRANSITION",
				ExpectedValue:    map[string]interface{}{"valid_state_flow": true},
				ActualValue:      map[string]interface{}{"state_flow_violated": true},
				ResolutionStatus: "UNRESOLVED",
			})
		}
	}

	// 4. Reconcile Account Balances
	balanceAudits, err := s.GetBalanceAudits(ctx)
	if err == nil {
		for _, b := range balanceAudits {
			if !b.IsReconciled {
				run.MismatchedTransactions++
				items = append(items, Item{
					ID:               uuid.New(),
					ReconciliationID: run.ID,
					DiscrepancyType:  "ACCOUNT_BALANCE_MISMATCH",
					ExpectedValue: map[string]interface{}{
						"account_number":     b.AccountNumber,
						"calculated_balance": b.CalculatedBalance.String(),
					},
					ActualValue: map[string]interface{}{
						"current_balance": b.CurrentBalance.String(),
						"net_variance":    b.NetVariance.String(),
					},
					ResolutionStatus: "UNRESOLVED",
				})
			}
		}
	}

	// 5. Persist Items
	for _, it := range items {
		expJSON, _ := json.Marshal(it.ExpectedValue)
		actJSON, _ := json.Marshal(it.ActualValue)
		_, _ = s.db.Pool.Exec(ctx, `
			INSERT INTO reconciliation_items (id, reconciliation_run_id, transaction_id, discrepancy_type, expected_value, actual_value, resolution_status, created_at)
			VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
		`, it.ID, it.ReconciliationID, it.TransactionID, it.DiscrepancyType, expJSON, actJSON, it.ResolutionStatus)
	}

	completedAt := time.Now().UTC()
	run.CompletedAt = &completedAt
	run.Status = "COMPLETED"
	run.Items = items

	// Update run record
	_, err = s.db.Pool.Exec(ctx, `
		UPDATE reconciliation_runs
		SET status = $1, total_transactions = $2, matched_transactions = $3,
		    missing_transactions = $4, duplicate_transactions = $5, mismatched_transactions = $6,
		    completed_at = $7
		WHERE id = $8
	`, run.Status, run.TotalTransactions, run.MatchedTransactions,
		run.MissingTransactions, run.DuplicateTransactions, run.MismatchedTransactions,
		run.CompletedAt, run.ID)
	if err != nil {
		slog.Error("Failed updating reconciliation run completion", "err", err)
	}

	slog.Info("Reconciliation completed",
		"total", run.TotalTransactions,
		"matched", run.MatchedTransactions,
		"missing", run.MissingTransactions,
		"duplicates", run.DuplicateTransactions,
		"mismatched", run.MismatchedTransactions,
	)

	return run, nil
}

func (s *Service) GetBalanceAudits(ctx context.Context) ([]BalanceAudit, error) {
	rows, err := s.db.Pool.Query(ctx, `
		SELECT 
			a.id, 
			a.account_number, 
			a.currency, 
			a.balance,
			COALESCE((
				SELECT SUM(amount) FROM transactions WHERE destination_account_id = a.id AND status = 'COMPLETED'
			), 0) -
			COALESCE((
				SELECT SUM(amount) FROM transactions WHERE source_account_id = a.id AND status = 'COMPLETED'
			), 0) as net_transfer_delta
		FROM accounts a
		ORDER BY a.account_number ASC
	`)
	if err != nil {
		return nil, fmt.Errorf("failed calculating balance audits: %w", err)
	}
	defer rows.Close()

	// Initial seed balance lookup for accounts
	initialBalances := map[string]decimal.Decimal{
		"ACC-CORP-ALPHA-1001": decimal.NewFromInt(10000000),
		"ACC-CORP-BETA-2002":  decimal.NewFromInt(5000000),
		"ACC-SETTLEMENT-3003": decimal.NewFromInt(50000000),
		"ACC-ESCROW-4004":     decimal.NewFromInt(25000000),
	}

	var audits []BalanceAudit
	for rows.Next() {
		var b BalanceAudit
		var netDelta decimal.Decimal
		if err := rows.Scan(
			&b.AccountID,
			&b.AccountNumber,
			&b.Currency,
			&b.CurrentBalance,
			&netDelta,
		); err != nil {
			return nil, err
		}

		initBal, hasInit := initialBalances[b.AccountNumber]
		if !hasInit {
			initBal = b.CurrentBalance.Sub(netDelta)
		}

		b.CalculatedBalance = initBal.Add(netDelta)
		b.NetVariance = b.CurrentBalance.Sub(b.CalculatedBalance)
		b.IsReconciled = b.NetVariance.Equal(decimal.Zero)

		audits = append(audits, b)
	}

	return audits, nil
}

func (s *Service) GetRunByID(ctx context.Context, id uuid.UUID) (*Run, error) {
	var run Run
	err := s.db.Pool.QueryRow(ctx, `
		SELECT id, status, total_transactions, matched_transactions, missing_transactions, duplicate_transactions, mismatched_transactions, started_at, completed_at
		FROM reconciliation_runs
		WHERE id = $1
	`, id).Scan(
		&run.ID,
		&run.Status,
		&run.TotalTransactions,
		&run.MatchedTransactions,
		&run.MissingTransactions,
		&run.DuplicateTransactions,
		&run.MismatchedTransactions,
		&run.StartedAt,
		&run.CompletedAt,
	)
	if err != nil {
		return nil, err
	}

	// Fetch items
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, reconciliation_run_id, transaction_id, discrepancy_type, expected_value, actual_value, resolution_status, created_at
		FROM reconciliation_items
		WHERE reconciliation_run_id = $1
	`, id)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var it Item
			var expBytes, actBytes []byte
			_ = rows.Scan(
				&it.ID,
				&it.ReconciliationID,
				&it.TransactionID,
				&it.DiscrepancyType,
				&expBytes,
				&actBytes,
				&it.ResolutionStatus,
				&it.CreatedAt,
			)
			_ = json.Unmarshal(expBytes, &it.ExpectedValue)
			_ = json.Unmarshal(actBytes, &it.ActualValue)
			run.Items = append(run.Items, it)
		}
	}

	return &run, nil
}

func (s *Service) ListRecentRuns(ctx context.Context, limit int) ([]Run, error) {
	if limit <= 0 || limit > 50 {
		limit = 10
	}
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, status, total_transactions, matched_transactions, missing_transactions, duplicate_transactions, mismatched_transactions, started_at, completed_at
		FROM reconciliation_runs
		ORDER BY started_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var runs []Run
	for rows.Next() {
		var run Run
		if err := rows.Scan(
			&run.ID,
			&run.Status,
			&run.TotalTransactions,
			&run.MatchedTransactions,
			&run.MissingTransactions,
			&run.DuplicateTransactions,
			&run.MismatchedTransactions,
			&run.StartedAt,
			&run.CompletedAt,
		); err != nil {
			return nil, err
		}
		runs = append(runs, run)
	}
	return runs, nil
}
