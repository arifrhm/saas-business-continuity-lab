package messaging

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"math/rand"
	"sync"
	"sync/atomic"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/transaction"
	"github.com/google/uuid"
	amqp "github.com/rabbitmq/amqp091-go"
)

type WorkerPool struct {
	db             *infrastructure.DB
	rmq            *infrastructure.RabbitMQ
	txService      *transaction.Service
	workerCount    int
	isPaused       atomic.Bool
	stopChan       chan struct{}
	wg             sync.WaitGroup
	processedCount atomic.Int64
}

func NewWorkerPool(
	db *infrastructure.DB,
	rmq *infrastructure.RabbitMQ,
	txService *transaction.Service,
	workerCount int,
) *WorkerPool {
	if workerCount <= 0 {
		workerCount = 4
	}
	return &WorkerPool{
		db:          db,
		rmq:         rmq,
		txService:   txService,
		workerCount: workerCount,
		stopChan:    make(chan struct{}),
	}
}

func (wp *WorkerPool) Start(ctx context.Context) error {
	// Set prefetch QoS
	if err := wp.rmq.Channel.Qos(wp.workerCount*2, 0, false); err != nil {
		return fmt.Errorf("failed setting RabbitMQ channel QoS: %w", err)
	}

	msgs, err := wp.rmq.Channel.Consume(
		infrastructure.QueueTransactions,
		"reliability_worker_group",
		false, // manual acknowledge
		false, // exclusive
		false, // no-local
		false, // no-wait
		nil,
	)
	if err != nil {
		return fmt.Errorf("failed registering RabbitMQ consumer: %w", err)
	}

	slog.Info("WorkerPool started successfully", "worker_count", wp.workerCount, "queue", infrastructure.QueueTransactions)

	for i := 0; i < wp.workerCount; i++ {
		wp.wg.Add(1)
		go wp.runWorker(ctx, i+1, msgs)
	}

	return nil
}

func (wp *WorkerPool) runWorker(ctx context.Context, id int, msgs <-chan amqp.Delivery) {
	defer wp.wg.Done()
	slog.Info("Worker thread initialized", "worker_id", id)

	for {
		select {
		case <-ctx.Done():
			slog.Info("Worker thread shutting down from context", "worker_id", id)
			return
		case <-wp.stopChan:
			slog.Info("Worker thread received stop signal", "worker_id", id)
			return
		case msg, ok := <-msgs:
			if !ok {
				slog.Warn("Messages channel closed", "worker_id", id)
				return
			}
			wp.handleDelivery(ctx, id, msg)
		}
	}
}

func (wp *WorkerPool) handleDelivery(ctx context.Context, workerID int, delivery amqp.Delivery) {
	// 1. Check if worker is paused via memory flag or DB simulation control
	for {
		var isPaused bool
		_ = wp.db.Pool.QueryRow(ctx, `
			SELECT enabled FROM simulation_controls WHERE key = 'worker_paused'
		`).Scan(&isPaused)

		if !isPaused && !wp.isPaused.Load() {
			break
		}

		// While paused: wait before retrying delivery check (does not ack, keeps message pending in queue!)
		slog.Warn("Worker paused by simulation: holding pending message in queue",
			"worker_id", workerID,
			"msg_id", delivery.MessageId,
		)
		time.Sleep(500 * time.Millisecond)

		select {
		case <-ctx.Done():
			_ = delivery.Nack(false, true) // requeue
			return
		case <-wp.stopChan:
			_ = delivery.Nack(false, true) // requeue
			return
		default:
		}
	}

	// 2. Check Latency Simulation
	var latencyEnabled bool
	var latencyConfig struct {
		LatencyMs int `json:"latency_ms"`
	}
	var latencyBytes []byte
	_ = wp.db.Pool.QueryRow(ctx, `
		SELECT enabled, config FROM simulation_controls WHERE key = 'network_latency_ms'
	`).Scan(&latencyEnabled, &latencyBytes)
	if latencyEnabled && len(latencyBytes) > 0 {
		_ = json.Unmarshal(latencyBytes, &latencyConfig)
		if latencyConfig.LatencyMs > 0 {
			slog.Info("SIMULATION INJECTION: Artificial latency injected", "worker_id", workerID, "ms", latencyConfig.LatencyMs)
			time.Sleep(time.Duration(latencyConfig.LatencyMs) * time.Millisecond)
		}
	}

	// 3. Check Random Failure Simulation
	var randomFailureEnabled bool
	var failConfig struct {
		RatePercent int `json:"rate_percent"`
	}
	var failBytes []byte
	_ = wp.db.Pool.QueryRow(ctx, `
		SELECT enabled, config FROM simulation_controls WHERE key = 'random_failure_rate'
	`).Scan(&randomFailureEnabled, &failBytes)
	if randomFailureEnabled && len(failBytes) > 0 {
		_ = json.Unmarshal(failBytes, &failConfig)
		if rand.Intn(100) < failConfig.RatePercent {
			slog.Error("SIMULATION INJECTION: Worker simulated crash/rejection", "worker_id", workerID, "message_id", delivery.MessageId)
			_ = delivery.Nack(false, true) // requeue to simulate retry
			return
		}
	}

	// 4. Parse Transaction Payload
	var payload struct {
		TransactionID string `json:"transaction_id"`
	}
	if err := json.Unmarshal(delivery.Body, &payload); err != nil {
		slog.Error("Invalid payload format received, rejecting to DLQ", "err", err, "body", string(delivery.Body))
		_ = delivery.Reject(false) // Send to DLQ
		return
	}

	txID, err := uuid.Parse(payload.TransactionID)
	if err != nil {
		slog.Error("Invalid transaction UUID in message, rejecting to DLQ", "raw_id", payload.TransactionID)
		_ = delivery.Reject(false)
		return
	}

	// 5. Execute Transaction with Idempotency & Durability Guarantees
	err = wp.txService.ProcessTransfer(ctx, delivery.MessageId, txID)
	if err != nil {
		slog.Error("Transfer processing returned error", "tx_id", txID, "err", err)
		// Requeue if transient, or DLQ if fatal
		_ = delivery.Nack(false, true)
		return
	}

	// 6. Explicitly Acknowledge Message
	if err := delivery.Ack(false); err != nil {
		slog.Error("Failed acknowledging RabbitMQ delivery", "msg_id", delivery.MessageId, "err", err)
		return
	}

	wp.processedCount.Add(1)
	slog.Info("Worker successfully processed and acknowledged message", "worker_id", workerID, "tx_id", txID)
}

func (wp *WorkerPool) Pause() {
	wp.isPaused.Store(true)
}

func (wp *WorkerPool) Resume() {
	wp.isPaused.Store(false)
}

func (wp *WorkerPool) Stop() {
	close(wp.stopChan)
	wp.wg.Wait()
}
