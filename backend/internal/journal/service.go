package journal

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Entry struct {
	ID            int64                  `json:"id"`
	TransactionID uuid.UUID              `json:"transaction_id"`
	EventType     string                 `json:"event_type"`
	PreviousState *string                `json:"previous_state,omitempty"`
	NewState      string                 `json:"new_state"`
	Metadata      map[string]interface{} `json:"metadata"`
	CreatedAt     time.Time              `json:"created_at"`
}

type Service struct {
	db *infrastructure.DB
}

func NewService(db *infrastructure.DB) *Service {
	return &Service{db: db}
}

func (s *Service) RecordTx(ctx context.Context, tx pgx.Tx, transactionID uuid.UUID, eventType string, prevState *string, newState string, metadata map[string]interface{}) error {
	metaJSON, err := json.Marshal(metadata)
	if err != nil {
		metaJSON = []byte("{}")
	}

	query := `
		INSERT INTO transaction_journal (transaction_id, event_type, previous_state, new_state, metadata, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
	`
	_, err = tx.Exec(ctx, query, transactionID, eventType, prevState, newState, metaJSON, time.Now().UTC())
	if err != nil {
		return fmt.Errorf("failed recording journal entry: %w", err)
	}
	return nil
}

func (s *Service) ListByTransactionID(ctx context.Context, transactionID uuid.UUID) ([]Entry, error) {
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, transaction_id, event_type, previous_state, new_state, metadata, created_at
		FROM transaction_journal
		WHERE transaction_id = $1
		ORDER BY id ASC
	`, transactionID)
	if err != nil {
		return nil, fmt.Errorf("failed fetching journal entries: %w", err)
	}
	defer rows.Close()

	var entries []Entry
	for rows.Next() {
		var entry Entry
		var metaBytes []byte
		if err := rows.Scan(
			&entry.ID,
			&entry.TransactionID,
			&entry.EventType,
			&entry.PreviousState,
			&entry.NewState,
			&metaBytes,
			&entry.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed scanning journal entry: %w", err)
		}
		if len(metaBytes) > 0 {
			_ = json.Unmarshal(metaBytes, &entry.Metadata)
		}
		entries = append(entries, entry)
	}
	return entries, nil
}

func (s *Service) ListRecent(ctx context.Context, limit int) ([]Entry, error) {
	if limit <= 0 || limit > 200 {
		limit = 50
	}
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, transaction_id, event_type, previous_state, new_state, metadata, created_at
		FROM transaction_journal
		ORDER BY id DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, fmt.Errorf("failed fetching recent journal entries: %w", err)
	}
	defer rows.Close()

	var entries []Entry
	for rows.Next() {
		var entry Entry
		var metaBytes []byte
		if err := rows.Scan(
			&entry.ID,
			&entry.TransactionID,
			&entry.EventType,
			&entry.PreviousState,
			&entry.NewState,
			&metaBytes,
			&entry.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed scanning journal entry: %w", err)
		}
		if len(metaBytes) > 0 {
			_ = json.Unmarshal(metaBytes, &entry.Metadata)
		}
		entries = append(entries, entry)
	}
	return entries, nil
}
