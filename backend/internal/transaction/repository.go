package transaction

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/journal"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/outbox"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Repository struct {
	db      *infrastructure.DB
	journal *journal.Service
	outbox  *outbox.Service
}

func NewRepository(db *infrastructure.DB, journalSvc *journal.Service, outboxSvc *outbox.Service) *Repository {
	return &Repository{
		db:      db,
		journal: journalSvc,
		outbox:  outboxSvc,
	}
}

func (r *Repository) List(ctx context.Context, limit int) ([]Transaction, error) {
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	rows, err := r.db.Pool.Query(ctx, `
		SELECT id, idempotency_key, source_account_id, destination_account_id, amount, currency, status, failure_reason, created_at, updated_at
		FROM transactions
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, fmt.Errorf("failed listing transactions: %w", err)
	}
	defer rows.Close()

	var txs []Transaction
	for rows.Next() {
		var tx Transaction
		if err := rows.Scan(
			&tx.ID,
			&tx.IdempotencyKey,
			&tx.SourceAccountID,
			&tx.DestinationAccountID,
			&tx.Amount,
			&tx.Currency,
			&tx.Status,
			&tx.FailureReason,
			&tx.CreatedAt,
			&tx.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed scanning transaction: %w", err)
		}
		txs = append(txs, tx)
	}
	return txs, nil
}

func (r *Repository) GetByID(ctx context.Context, id uuid.UUID) (*Transaction, error) {
	var tx Transaction
	err := r.db.Pool.QueryRow(ctx, `
		SELECT id, idempotency_key, source_account_id, destination_account_id, amount, currency, status, failure_reason, created_at, updated_at
		FROM transactions
		WHERE id = $1
	`, id).Scan(
		&tx.ID,
		&tx.IdempotencyKey,
		&tx.SourceAccountID,
		&tx.DestinationAccountID,
		&tx.Amount,
		&tx.Currency,
		&tx.Status,
		&tx.FailureReason,
		&tx.CreatedAt,
		&tx.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrTransactionNotFound
		}
		return nil, err
	}
	return &tx, nil
}

func (r *Repository) GetByIdempotencyKey(ctx context.Context, key string) (*Transaction, error) {
	var tx Transaction
	err := r.db.Pool.QueryRow(ctx, `
		SELECT id, idempotency_key, source_account_id, destination_account_id, amount, currency, status, failure_reason, created_at, updated_at
		FROM transactions
		WHERE idempotency_key = $1
	`, key).Scan(
		&tx.ID,
		&tx.IdempotencyKey,
		&tx.SourceAccountID,
		&tx.DestinationAccountID,
		&tx.Amount,
		&tx.Currency,
		&tx.Status,
		&tx.FailureReason,
		&tx.CreatedAt,
		&tx.UpdatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &tx, nil
}

func (r *Repository) CreateIntentWithOutbox(ctx context.Context, req CreateTransferRequest) (*Transaction, bool, error) {
	// First check idempotency key
	existing, err := r.GetByIdempotencyKey(ctx, req.IdempotencyKey)
	if err != nil {
		return nil, false, err
	}
	if existing != nil {
		// Idempotency match: check if attributes match
		if existing.SourceAccountID == req.SourceAccountID &&
			existing.DestinationAccountID == req.DestinationAccountID &&
			existing.Amount.Equal(req.Amount) &&
			existing.Currency == req.Currency {
			return existing, true, nil
		}
		return nil, false, ErrDuplicateIdempotency
	}

	txID := uuid.New()
	now := time.Now().UTC()
	createdTx := &Transaction{
		ID:                   txID,
		IdempotencyKey:       req.IdempotencyKey,
		SourceAccountID:      req.SourceAccountID,
		DestinationAccountID: req.DestinationAccountID,
		Amount:               req.Amount,
		Currency:             req.Currency,
		Status:               StatusPending,
		CreatedAt:            now,
		UpdatedAt:            now,
	}

	dbTx, err := r.db.Pool.Begin(ctx)
	if err != nil {
		return nil, false, fmt.Errorf("failed starting database transaction: %w", err)
	}
	defer dbTx.Rollback(ctx)

	// 1. Insert Transaction record
	insertQuery := `
		INSERT INTO transactions (id, idempotency_key, source_account_id, destination_account_id, amount, currency, status, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
	`
	_, err = dbTx.Exec(ctx, insertQuery,
		createdTx.ID,
		createdTx.IdempotencyKey,
		createdTx.SourceAccountID,
		createdTx.DestinationAccountID,
		createdTx.Amount,
		createdTx.Currency,
		createdTx.Status,
		createdTx.CreatedAt,
		createdTx.UpdatedAt,
	)
	if err != nil {
		return nil, false, fmt.Errorf("failed saving transaction intent: %w", err)
	}

	// 2. Insert into Immutable Transaction Journal
	meta := map[string]interface{}{
		"action":        "CREATE_TRANSFER_INTENT",
		"amount":        req.Amount.String(),
		"source_acc":    req.SourceAccountID.String(),
		"dest_acc":      req.DestinationAccountID.String(),
		"initial_state": StatusPending,
	}
	if err := r.journal.RecordTx(ctx, dbTx, txID, "INTENT_RECORDED", nil, StatusPending, meta); err != nil {
		return nil, false, fmt.Errorf("failed recording transaction journal: %w", err)
	}

	// 3. Atomically write to Transactional Outbox
	outboxPayload := map[string]interface{}{
		"transaction_id":         txID.String(),
		"idempotency_key":        req.IdempotencyKey,
		"source_account_id":      req.SourceAccountID.String(),
		"destination_account_id": req.DestinationAccountID.String(),
		"amount":                 req.Amount.String(),
		"currency":               req.Currency,
	}
	if _, err := r.outbox.StoreTx(ctx, dbTx, txID, "transaction.created", outboxPayload); err != nil {
		return nil, false, fmt.Errorf("failed writing outbox event: %w", err)
	}

	// Commit PostgreSQL transaction
	if err := dbTx.Commit(ctx); err != nil {
		return nil, false, fmt.Errorf("failed committing transaction creation tx: %w", err)
	}

	return createdTx, false, nil
}

func (r *Repository) MarkProcessedMessage(ctx context.Context, messageID, consumerName string) (bool, error) {
	tag, err := r.db.Pool.Exec(ctx, `
		INSERT INTO processed_messages (message_id, consumer_name, processed_at)
		VALUES ($1, $2, $3)
		ON CONFLICT (message_id, consumer_name) DO NOTHING
	`, messageID, consumerName, time.Now().UTC())
	if err != nil {
		return false, err
	}
	// RowsAffected > 0 means first time processed. If 0, it was already processed (duplicate delivery!)
	return tag.RowsAffected() > 0, nil
}
