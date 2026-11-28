package transaction

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/account"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/journal"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promauto"
	"github.com/shopspring/decimal"
)

var (
	metricTransactionsTotal = promauto.NewCounterVec(
		prometheus.CounterOpts{
			Name: "saas_transactions_total",
			Help: "Total transactions processed by status",
		},
		[]string{"status"},
	)
	metricDuplicatesPrevented = promauto.NewCounter(
		prometheus.CounterOpts{
			Name: "saas_duplicate_messages_prevented_total",
			Help: "Total duplicate message delivery attempts prevented by idempotency",
		},
	)
	metricProcessingDuration = promauto.NewHistogram(
		prometheus.HistogramOpts{
			Name:    "saas_transaction_processing_duration_seconds",
			Help:    "Duration of transaction processing in seconds",
			Buckets: prometheus.DefBuckets,
		},
	)
)

type Service struct {
	db          *infrastructure.DB
	repo        *Repository
	accountRepo *account.Repository
	journalSvc  *journal.Service
}

func NewService(
	db *infrastructure.DB,
	repo *Repository,
	accountRepo *account.Repository,
	journalSvc *journal.Service,
) *Service {
	return &Service{
		db:          db,
		repo:        repo,
		accountRepo: accountRepo,
		journalSvc:  journalSvc,
	}
}

func (s *Service) CreateTransfer(ctx context.Context, req CreateTransferRequest) (*Transaction, bool, error) {
	if req.SourceAccountID == req.DestinationAccountID {
		return nil, false, ErrSameAccountTransfer
	}
	if req.Amount.LessThanOrEqual(decimal.Zero) {
		return nil, false, ErrInvalidAmount
	}
	if req.Currency == "" {
		req.Currency = "IDR"
	}
	if req.IdempotencyKey == "" {
		req.IdempotencyKey = uuid.New().String()
	}

	tx, isExisting, err := s.repo.CreateIntentWithOutbox(ctx, req)
	if err != nil {
		return nil, false, err
	}

	if isExisting {
		slog.Info("Idempotent request matched existing transaction", "id", tx.ID, "key", req.IdempotencyKey)
		return tx, true, nil
	}

	slog.Info("Transfer intent registered and outbox event created", "id", tx.ID, "amount", req.Amount)
	return tx, false, nil
}

func (s *Service) ProcessTransfer(ctx context.Context, messageID string, transactionID uuid.UUID) error {
	timer := prometheus.NewTimer(metricProcessingDuration)
	defer timer.ObserveDuration()

	// 1. Consumer Deduplication Check
	firstTime, err := s.repo.MarkProcessedMessage(ctx, messageID, "transfer_worker")
	if err != nil {
		return fmt.Errorf("error verifying processed message: %w", err)
	}
	if !firstTime {
		metricDuplicatesPrevented.Inc()
		slog.Warn("DUPLICATE MESSAGE DETECTED & PREVENTED: Already processed message", "message_id", messageID, "transaction_id", transactionID)
		
		// Log infrastructure event for duplicate prevention
		_, _ = s.db.Pool.Exec(ctx, `
			INSERT INTO infrastructure_events (component, event_type, severity, description, created_at)
			VALUES ('WorkerConsumer', 'DUPLICATE_DELIVERY_PREVENTED', 'WARNING', $1, NOW())
		`, fmt.Sprintf("Suppressed duplicate delivery for message %s (Tx: %s)", messageID, transactionID))
		return nil
	}

	// 2. Open PostgreSQL Transaction
	dbTx, err := s.db.Pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("failed starting processing transaction: %w", err)
	}
	defer dbTx.Rollback(ctx)

	// 3. Lock Transaction Record
	var currentTx Transaction
	err = dbTx.QueryRow(ctx, `
		SELECT id, idempotency_key, source_account_id, destination_account_id, amount, currency, status, failure_reason, created_at, updated_at
		FROM transactions
		WHERE id = $1
		FOR UPDATE
	`, transactionID).Scan(
		&currentTx.ID,
		&currentTx.IdempotencyKey,
		&currentTx.SourceAccountID,
		&currentTx.DestinationAccountID,
		&currentTx.Amount,
		&currentTx.Currency,
		&currentTx.Status,
		&currentTx.FailureReason,
		&currentTx.CreatedAt,
		&currentTx.UpdatedAt,
	)
	if err != nil {
		return fmt.Errorf("transaction not found during processing: %w", err)
	}

	// If already in terminal state, return
	if currentTx.Status == StatusCompleted {
		slog.Info("Transaction already completed, skipping", "id", currentTx.ID)
		return nil
	}
	if currentTx.Status == StatusFailed || currentTx.Status == StatusCancelled {
		slog.Warn("Transaction already failed or cancelled, skipping", "id", currentTx.ID, "status", currentTx.Status)
		return nil
	}

	// Update state to PROCESSING
	prevState := currentTx.Status
	_, err = dbTx.Exec(ctx, `
		UPDATE transactions
		SET status = $1, updated_at = $2
		WHERE id = $3
	`, StatusProcessing, time.Now().UTC(), currentTx.ID)
	if err != nil {
		return fmt.Errorf("failed updating status to PROCESSING: %w", err)
	}

	_ = s.journalSvc.RecordTx(ctx, dbTx, currentTx.ID, "STATUS_CHANGE", &prevState, StatusProcessing, map[string]interface{}{
		"worker": "transfer_worker",
	})

	// 4. Lock Accounts Deterministically
	sourceAcc, destAcc, err := s.accountRepo.LockTwoAccountsForTransfer(ctx, dbTx, currentTx.SourceAccountID, currentTx.DestinationAccountID)
	if err != nil {
		failReason := fmt.Sprintf("Failed locking accounts: %v", err)
		return s.failTransaction(ctx, dbTx, currentTx.ID, StatusProcessing, failReason)
	}

	// 5. Business Validations
	if sourceAcc.Status != account.StatusActive || destAcc.Status != account.StatusActive {
		failReason := "One or both accounts are not in ACTIVE status"
		return s.failTransaction(ctx, dbTx, currentTx.ID, StatusProcessing, failReason)
	}

	if sourceAcc.Currency != currentTx.Currency || destAcc.Currency != currentTx.Currency {
		failReason := fmt.Sprintf("Currency mismatch: tx requires %s", currentTx.Currency)
		return s.failTransaction(ctx, dbTx, currentTx.ID, StatusProcessing, failReason)
	}

	if sourceAcc.Balance.LessThan(currentTx.Amount) {
		failReason := fmt.Sprintf("Insufficient balance: account has %s, required %s", sourceAcc.Balance.String(), currentTx.Amount.String())
		return s.failTransaction(ctx, dbTx, currentTx.ID, StatusProcessing, failReason)
	}

	// 6. Apply Debit & Credit
	newSourceBalance := sourceAcc.Balance.Sub(currentTx.Amount)
	newDestBalance := destAcc.Balance.Add(currentTx.Amount)

	if err := s.accountRepo.UpdateBalance(ctx, dbTx, sourceAcc.ID, newSourceBalance); err != nil {
		return fmt.Errorf("failed updating source balance: %w", err)
	}
	if err := s.accountRepo.UpdateBalance(ctx, dbTx, destAcc.ID, newDestBalance); err != nil {
		return fmt.Errorf("failed updating destination balance: %w", err)
	}

	// 7. Complete Transaction
	_, err = dbTx.Exec(ctx, `
		UPDATE transactions
		SET status = $1, updated_at = $2
		WHERE id = $3
	`, StatusCompleted, time.Now().UTC(), currentTx.ID)
	if err != nil {
		return fmt.Errorf("failed updating status to COMPLETED: %w", err)
	}

	// 8. Record Immutable Journal Entry with Audit Balance Diff
	procState := StatusProcessing
	journalMeta := map[string]interface{}{
		"source_account_number": sourceAcc.AccountNumber,
		"source_balance_before": sourceAcc.Balance.String(),
		"source_balance_after":  newSourceBalance.String(),
		"dest_account_number":   destAcc.AccountNumber,
		"dest_balance_before":   destAcc.Balance.String(),
		"dest_balance_after":    newDestBalance.String(),
		"amount_transferred":    currentTx.Amount.String(),
		"currency":              currentTx.Currency,
	}
	if err := s.journalSvc.RecordTx(ctx, dbTx, currentTx.ID, "BALANCE_TRANSFERRED", &procState, StatusCompleted, journalMeta); err != nil {
		return fmt.Errorf("failed writing journal completion entry: %w", err)
	}

	// 9. Commit DB Transaction
	if err := dbTx.Commit(ctx); err != nil {
		return fmt.Errorf("failed committing completion transaction: %w", err)
	}

	metricTransactionsTotal.WithLabelValues("COMPLETED").Inc()
	slog.Info("TRANSACTION COMPLETED ATOMICALLY",
		"id", currentTx.ID,
		"amount", currentTx.Amount.String(),
		"source_balance", newSourceBalance.String(),
		"dest_balance", newDestBalance.String(),
	)

	return nil
}

func (s *Service) failTransaction(ctx context.Context, tx pgx.Tx, txID uuid.UUID, fromState, reason string) error {
	_, err := tx.Exec(ctx, `
		UPDATE transactions
		SET status = $1, failure_reason = $2, updated_at = $3
		WHERE id = $4
	`, StatusFailed, reason, time.Now().UTC(), txID)
	if err != nil {
		return fmt.Errorf("failed marking transaction as failed: %w", err)
	}

	_ = s.journalSvc.RecordTx(ctx, tx, txID, "TRANSACTION_FAILED", &fromState, StatusFailed, map[string]interface{}{
		"reason": reason,
	})

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("failed committing failure state: %w", err)
	}

	metricTransactionsTotal.WithLabelValues("FAILED").Inc()
	slog.Warn("Transaction marked as FAILED", "id", txID, "reason", reason)
	return nil
}

func (s *Service) GetByID(ctx context.Context, id uuid.UUID) (*Transaction, error) {
	return s.repo.GetByID(ctx, id)
}

func (s *Service) List(ctx context.Context, limit int) ([]Transaction, error) {
	return s.repo.List(ctx, limit)
}
