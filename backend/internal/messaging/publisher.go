package messaging

import (
	"context"
	"log/slog"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/outbox"
)

type OutboxPublisher struct {
	db       *infrastructure.DB
	rmq      *infrastructure.RabbitMQ
	outbox   *outbox.Service
	stopChan chan struct{}
}

func NewOutboxPublisher(
	db *infrastructure.DB,
	rmq *infrastructure.RabbitMQ,
	outboxSvc *outbox.Service,
) *OutboxPublisher {
	return &OutboxPublisher{
		db:       db,
		rmq:      rmq,
		outbox:   outboxSvc,
		stopChan: make(chan struct{}),
	}
}

func (p *OutboxPublisher) Start(ctx context.Context, interval time.Duration) {
	ticker := time.NewTicker(interval)
	go func() {
		slog.Info("Outbox publisher background poller started", "interval", interval)
		for {
			select {
			case <-ctx.Done():
				ticker.Stop()
				return
			case <-p.stopChan:
				ticker.Stop()
				return
			case <-ticker.C:
				p.PublishBatch(ctx)
			}
		}
	}()
}

func (p *OutboxPublisher) Stop() {
	close(p.stopChan)
}

func (p *OutboxPublisher) PublishBatch(ctx context.Context) {
	// Check if primary is isolated or db outage simulated
	var dbOutage bool
	_ = p.db.Pool.QueryRow(ctx, `
		SELECT enabled FROM simulation_controls WHERE key = 'db_outage_simulated'
	`).Scan(&dbOutage)
	if dbOutage {
		slog.Warn("Outbox poller paused: db_outage_simulated active")
		return
	}

	events, err := p.outbox.FetchUnpublished(ctx, 50)
	if err != nil {
		slog.Error("Failed querying outbox events", "err", err)
		return
	}

	if len(events) == 0 {
		return
	}

	// Check if duplicate delivery simulation is enabled
	var duplicateDelivery bool
	_ = p.db.Pool.QueryRow(ctx, `
		SELECT enabled FROM simulation_controls WHERE key = 'duplicate_delivery_rate'
	`).Scan(&duplicateDelivery)

	for _, evt := range events {
		msgID := evt.ID.String()
		body := evt.Payload

		// Publish to RabbitMQ
		err := p.rmq.Publish(
			ctx,
			infrastructure.ExchangeTransactions,
			infrastructure.RoutingKeyProcess,
			body,
			msgID,
		)
		if err != nil {
			slog.Error("Failed publishing outbox event to RabbitMQ", "id", evt.ID, "err", err)
			_ = p.outbox.IncrementRetry(ctx, evt.ID)
			continue
		}

		// If duplicate delivery simulation is triggered, intentionally send a second identical message!
		if duplicateDelivery {
			slog.Warn("SIMULATION INJECTION: Sending duplicate message intentionally", "message_id", msgID)
			_ = p.rmq.Publish(
				ctx,
				infrastructure.ExchangeTransactions,
				infrastructure.RoutingKeyProcess,
				body,
				msgID, // identical message_id
			)
		}

		if err := p.outbox.MarkPublished(ctx, evt.ID); err != nil {
			slog.Error("Failed marking outbox event as published", "id", evt.ID, "err", err)
		}
	}
}
