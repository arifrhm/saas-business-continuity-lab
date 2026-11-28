package outbox

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

type Event struct {
	ID          uuid.UUID       `json:"id"`
	AggregateID uuid.UUID       `json:"aggregate_id"`
	EventType   string          `json:"event_type"`
	Payload     json.RawMessage `json:"payload"`
	PublishedAt *time.Time      `json:"published_at,omitempty"`
	RetryCount  int             `json:"retry_count"`
	CreatedAt   time.Time       `json:"created_at"`
}

type Service struct {
	db *infrastructure.DB
}

func NewService(db *infrastructure.DB) *Service {
	return &Service{db: db}
}

func (s *Service) StoreTx(ctx context.Context, tx pgx.Tx, aggregateID uuid.UUID, eventType string, payload interface{}) (uuid.UUID, error) {
	payloadBytes, err := json.Marshal(payload)
	if err != nil {
		return uuid.Nil, fmt.Errorf("failed marshalling outbox payload: %w", err)
	}

	id := uuid.New()
	query := `
		INSERT INTO outbox_events (id, aggregate_id, event_type, payload, retry_count, created_at)
		VALUES ($1, $2, $3, $4, 0, $5)
	`
	_, err = tx.Exec(ctx, query, id, aggregateID, eventType, payloadBytes, time.Now().UTC())
	if err != nil {
		return uuid.Nil, fmt.Errorf("failed inserting outbox event: %w", err)
	}
	return id, nil
}

func (s *Service) FetchUnpublished(ctx context.Context, limit int) ([]Event, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	rows, err := s.db.Pool.Query(ctx, `
		SELECT id, aggregate_id, event_type, payload, published_at, retry_count, created_at
		FROM outbox_events
		WHERE published_at IS NULL
		ORDER BY created_at ASC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, fmt.Errorf("failed querying unpublished outbox events: %w", err)
	}
	defer rows.Close()

	var events []Event
	for rows.Next() {
		var evt Event
		if err := rows.Scan(
			&evt.ID,
			&evt.AggregateID,
			&evt.EventType,
			&evt.Payload,
			&evt.PublishedAt,
			&evt.RetryCount,
			&evt.CreatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed scanning outbox event: %w", err)
		}
		events = append(events, evt)
	}
	return events, nil
}

func (s *Service) MarkPublished(ctx context.Context, eventID uuid.UUID) error {
	now := time.Now().UTC()
	_, err := s.db.Pool.Exec(ctx, `
		UPDATE outbox_events
		SET published_at = $1
		WHERE id = $2
	`, now, eventID)
	return err
}

func (s *Service) IncrementRetry(ctx context.Context, eventID uuid.UUID) error {
	_, err := s.db.Pool.Exec(ctx, `
		UPDATE outbox_events
		SET retry_count = retry_count + 1
		WHERE id = $1
	`, eventID)
	return err
}
