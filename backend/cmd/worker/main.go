package main

import (
	"context"
	"log/slog"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/account"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/journal"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/messaging"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/outbox"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/transaction"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	slog.Info("Starting Standalone Transaction Worker Service...")

	pgURL := os.Getenv("DATABASE_URL")
	if pgURL == "" {
		pgURL = "postgres://postgres:postgres@localhost:5433/saas_reliability?sslmode=disable"
	}
	rmqURL := os.Getenv("RABBITMQ_URL")
	if rmqURL == "" {
		rmqURL = "amqp://guest:guest@localhost:5672/"
	}
	workerCount := 4
	if cStr := os.Getenv("WORKER_COUNT"); cStr != "" {
		if c, err := strconv.Atoi(cStr); err == nil && c > 0 {
			workerCount = c
		}
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	db, err := infrastructure.NewDB(ctx, pgURL)
	if err != nil {
		slog.Error("Worker failed connecting to database", "err", err)
		os.Exit(1)
	}
	defer db.Close()

	rmq, err := infrastructure.NewRabbitMQ(rmqURL)
	if err != nil {
		slog.Error("Worker failed connecting to RabbitMQ", "err", err)
		os.Exit(1)
	}
	defer rmq.Close()

	accountRepo := account.NewRepository(db)
	journalSvc := journal.NewService(db)
	outboxSvc := outbox.NewService(db)
	txRepo := transaction.NewRepository(db, journalSvc, outboxSvc)
	txSvc := transaction.NewService(db, txRepo, accountRepo, journalSvc)

	// Start Outbox Poller
	publisher := messaging.NewOutboxPublisher(db, rmq, outboxSvc)
	publisher.Start(ctx, 200*time.Millisecond)
	defer publisher.Stop()

	// Start Worker Pool
	workerPool := messaging.NewWorkerPool(db, rmq, txSvc, workerCount)
	if err := workerPool.Start(ctx); err != nil {
		slog.Error("Failed starting worker pool", "err", err)
		os.Exit(1)
	}
	defer workerPool.Stop()

	slog.Info("Worker pool initialized and listening for events", "count", workerCount)

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	slog.Info("Shutting down worker service...")
}
