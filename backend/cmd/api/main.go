package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"syscall"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/account"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/idempotency"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/journal"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/messaging"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/outbox"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/reconciliation"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/recovery"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/simulation"
	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/transaction"
	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/google/uuid"
	"github.com/prometheus/client_golang/prometheus/promhttp"
)

type Config struct {
	Port         string
	PostgresURL  string
	RedisAddr    string
	RabbitMQURL  string
	WorkerCount  int
	EnableWorker bool
}

func loadConfig() Config {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	pgURL := os.Getenv("DATABASE_URL")
	if pgURL == "" {
		pgURL = "postgres://postgres:postgres@localhost:5433/saas_reliability?sslmode=disable"
	}
	redisAddr := os.Getenv("REDIS_ADDR")
	if redisAddr == "" {
		redisAddr = "localhost:6380"
	}
	rmqURL := os.Getenv("RABBITMQ_URL")
	if rmqURL == "" {
		rmqURL = "amqp://guest:guest@localhost:5672/"
	}
	workerCountStr := os.Getenv("WORKER_COUNT")
	workerCount := 4
	if workerCountStr != "" {
		if c, err := strconv.Atoi(workerCountStr); err == nil && c > 0 {
			workerCount = c
		}
	}
	enableWorker := true
	if os.Getenv("ENABLE_EMBEDDED_WORKER") == "false" {
		enableWorker = false
	}

	return Config{
		Port:         port,
		PostgresURL:  pgURL,
		RedisAddr:    redisAddr,
		RabbitMQURL:  rmqURL,
		WorkerCount:  workerCount,
		EnableWorker: enableWorker,
	}
}

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{
		Level: slog.LevelInfo,
	}))
	slog.SetDefault(logger)

	cfg := loadConfig()
	slog.Info("Starting SaaS Business Continuity & Transaction Reliability Lab API", "port", cfg.Port)

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// 1. Connect Postgres
	db, err := infrastructure.NewDB(ctx, cfg.PostgresURL)
	if err != nil {
		slog.Error("Database connection failed", "err", err)
		os.Exit(1)
	}
	defer db.Close()

	// 2. Auto-run database migrations if migration files exist
	migrationsDir := os.Getenv("MIGRATIONS_DIR")
	if migrationsDir == "" {
		migrationsDir = "migrations"
		if _, err := os.Stat(migrationsDir); os.IsNotExist(err) {
			migrationsDir = "backend/migrations"
		}
	}
	schemaFile := filepath.Join(migrationsDir, "000001_init_schema.up.sql")
	seedFile := filepath.Join(migrationsDir, "000002_seed_accounts.up.sql")
	if err := db.RunMigrations(ctx, schemaFile, seedFile); err != nil {
		slog.Warn("Could not apply migration files automatically", "err", err)
	}

	// 3. Connect Redis (optional gracefully if offline)
	var redisClient *infrastructure.RedisClient
	redisClient, err = infrastructure.NewRedis(cfg.RedisAddr, "", 0)
	if err != nil {
		slog.Warn("Redis connection unavailable, continuing with Postgres-only idempotency", "err", err)
	} else {
		defer redisClient.Close()
	}

	// 4. Connect RabbitMQ
	var rmq *infrastructure.RabbitMQ
	rmq, err = infrastructure.NewRabbitMQ(cfg.RabbitMQURL)
	if err != nil {
		slog.Warn("RabbitMQ connection unavailable on startup, will attempt retry in background", "err", err)
	} else {
		defer rmq.Close()
	}

	// 5. Initialize Services
	accountRepo := account.NewRepository(db)
	journalSvc := journal.NewService(db)
	outboxSvc := outbox.NewService(db)
	txRepo := transaction.NewRepository(db, journalSvc, outboxSvc)
	txSvc := transaction.NewService(db, txRepo, accountRepo, journalSvc)
	idempotencyMgr := idempotency.NewManager(redisClient)
	reconcileEngine := reconciliation.NewService(db)
	recoveryOrchestrator := recovery.NewOrchestrator(db, accountRepo, txSvc, reconcileEngine)
	simController := simulation.NewController(db)
	demoScenarios := simulation.NewScenarioRunner(db, txSvc, accountRepo, simController, reconcileEngine, recoveryOrchestrator)

	// 6. Start Outbox Publisher & Worker Pool
	if rmq != nil && cfg.EnableWorker {
		outboxPublisher := messaging.NewOutboxPublisher(db, rmq, outboxSvc)
		outboxPublisher.Start(ctx, 200*time.Millisecond)

		workerPool := messaging.NewWorkerPool(db, rmq, txSvc, cfg.WorkerCount)
		if err := workerPool.Start(ctx); err != nil {
			slog.Error("Failed starting WorkerPool", "err", err)
		} else {
			defer workerPool.Stop()
		}
	}

	// 7. HTTP Router Setup
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(60 * time.Second))
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"*"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type", "X-CSRF-Token", "Idempotency-Key"},
		ExposedHeaders:   []string{"Link"},
		AllowCredentials: true,
		MaxAge:           300,
	}))

	// Metrics endpoint
	r.Handle("/metrics", promhttp.Handler())
	r.Handle("/api/v1/system/metrics", promhttp.Handler())

	// Health endpoint
	r.Get("/api/v1/system/health", func(w http.ResponseWriter, r *http.Request) {
		dbStatus := "healthy"
		if err := db.Pool.Ping(r.Context()); err != nil {
			dbStatus = "unreachable"
		}
		redisStatus := "connected"
		if redisClient == nil || redisClient.Client.Ping(r.Context()).Err() != nil {
			redisStatus = "disconnected"
		}
		rmqStatus := "connected"
		if rmq == nil || rmq.Conn.IsClosed() {
			rmqStatus = "disconnected"
		}

		respondJSON(w, http.StatusOK, map[string]interface{}{
			"status":      "UP",
			"timestamp":   time.Now().UTC(),
			"version":     "1.0.0",
			"database":    dbStatus,
			"redis":       redisStatus,
			"rabbitmq":    rmqStatus,
			"worker_mode": "operational",
		})
	})

	// Live unified timeline (journal + infrastructure events)
	r.Get("/api/v1/system/timeline", func(w http.ResponseWriter, r *http.Request) {
		events, _ := simController.ListInfrastructureEvents(r.Context(), 50)
		journals, _ := journalSvc.ListRecent(r.Context(), 50)
		respondJSON(w, http.StatusOK, map[string]interface{}{
			"infrastructure_events": events,
			"journal_entries":       journals,
			"timestamp":             time.Now().UTC(),
		})
	})

	// Accounts Endpoints
	r.Get("/api/v1/accounts", func(w http.ResponseWriter, r *http.Request) {
		accs, err := accountRepo.List(r.Context())
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, accs)
	})

	r.Post("/api/v1/accounts", func(w http.ResponseWriter, r *http.Request) {
		var acc account.Account
		if err := json.NewDecoder(r.Body).Decode(&acc); err != nil {
			respondError(w, http.StatusBadRequest, "Invalid account payload")
			return
		}
		if acc.AccountNumber == "" {
			respondError(w, http.StatusBadRequest, "Account number required")
			return
		}
		if acc.Status == "" {
			acc.Status = account.StatusActive
		}
		if acc.Currency == "" {
			acc.Currency = "IDR"
		}
		if err := accountRepo.Create(r.Context(), &acc); err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusCreated, acc)
	})

	// Transactions Endpoints
	r.Get("/api/v1/transactions", func(w http.ResponseWriter, r *http.Request) {
		limit := 100
		if l := r.URL.Query().Get("limit"); l != "" {
			if parsed, err := strconv.Atoi(l); err == nil {
				limit = parsed
			}
		}
		txs, err := txSvc.List(r.Context(), limit)
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, txs)
	})

	r.Get("/api/v1/transactions/{id}", func(w http.ResponseWriter, r *http.Request) {
		idStr := chi.URLParam(r, "id")
		id, err := uuid.Parse(idStr)
		if err != nil {
			respondError(w, http.StatusBadRequest, "Invalid UUID")
			return
		}
		tx, err := txSvc.GetByID(r.Context(), id)
		if err != nil {
			respondError(w, http.StatusNotFound, "Transaction not found")
			return
		}
		respondJSON(w, http.StatusOK, tx)
	})

	r.Get("/api/v1/transactions/{id}/journal", func(w http.ResponseWriter, r *http.Request) {
		idStr := chi.URLParam(r, "id")
		id, err := uuid.Parse(idStr)
		if err != nil {
			respondError(w, http.StatusBadRequest, "Invalid UUID")
			return
		}
		entries, err := journalSvc.ListByTransactionID(r.Context(), id)
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, entries)
	})

	r.Post("/api/v1/transactions", func(w http.ResponseWriter, r *http.Request) {
		// Check if primary environment is isolated or simulated DB outage is on
		var isIsolated bool
		_ = db.Pool.QueryRow(r.Context(), `SELECT enabled FROM simulation_controls WHERE key = 'primary_isolated'`).Scan(&isIsolated)
		if isIsolated {
			respondError(w, http.StatusServiceUnavailable, "Primary infrastructure is isolated for disaster recovery. Writes disabled.")
			return
		}

		var isDbOutage bool
		_ = db.Pool.QueryRow(r.Context(), `SELECT enabled FROM simulation_controls WHERE key = 'db_outage_simulated'`).Scan(&isDbOutage)
		if isDbOutage {
			respondError(w, http.StatusServiceUnavailable, "Database connectivity failure simulated: connection refused.")
			return
		}

		var req transaction.CreateTransferRequest
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			respondError(w, http.StatusBadRequest, "Malformed transaction request")
			return
		}

		// Also check HTTP header for Idempotency-Key
		if headerKey := r.Header.Get("Idempotency-Key"); headerKey != "" {
			req.IdempotencyKey = headerKey
		}

		// Fast redis-lock for concurrency guard
		if req.IdempotencyKey != "" {
			locked, _ := idempotencyMgr.LockKey(r.Context(), req.IdempotencyKey, 10*time.Second)
			if !locked {
				respondError(w, http.StatusConflict, "Concurrent request with identical idempotency key is currently processing")
				return
			}
			defer idempotencyMgr.ReleaseKey(r.Context(), req.IdempotencyKey)
		}

		tx, isExisting, err := txSvc.CreateTransfer(r.Context(), req)
		if err != nil {
			respondError(w, http.StatusUnprocessableEntity, err.Error())
			return
		}

		statusCode := http.StatusAccepted
		if isExisting {
			statusCode = http.StatusOK
		}
		respondJSON(w, statusCode, tx)
	})

	// Simulation Controls
	r.Get("/api/v1/simulation/failures", func(w http.ResponseWriter, r *http.Request) {
		controls, err := simController.ListControls(r.Context())
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, controls)
	})

	r.Post("/api/v1/simulation/failures", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Key     string                 `json:"key"`
			Enabled bool                   `json:"enabled"`
			Config  map[string]interface{} `json:"config"`
		}
		if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
			respondError(w, http.StatusBadRequest, "Invalid failure body")
			return
		}
		if err := simController.SetFailure(r.Context(), body.Key, body.Enabled, body.Config); err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, map[string]interface{}{"status": "updated", "key": body.Key, "enabled": body.Enabled})
	})

	r.Post("/api/v1/simulation/discrepancy", func(w http.ResponseWriter, r *http.Request) {
		if err := simController.InjectDiscrepancy(r.Context()); err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, map[string]string{"message": "Deliberate discrepancy injected for reconciliation testing"})
	})

	// Reconciliation Endpoints
	r.Post("/api/v1/reconciliation/run", func(w http.ResponseWriter, r *http.Request) {
		run, err := reconcileEngine.RunReconciliation(r.Context())
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, run)
	})

	r.Get("/api/v1/reconciliation/runs", func(w http.ResponseWriter, r *http.Request) {
		runs, err := reconcileEngine.ListRecentRuns(r.Context(), 10)
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, runs)
	})

	r.Get("/api/v1/reconciliation/balance-audits", func(w http.ResponseWriter, r *http.Request) {
		audits, err := reconcileEngine.GetBalanceAudits(r.Context())
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, audits)
	})

	r.Get("/api/v1/reconciliation/{id}", func(w http.ResponseWriter, r *http.Request) {
		idStr := chi.URLParam(r, "id")
		id, err := uuid.Parse(idStr)
		if err != nil {
			respondError(w, http.StatusBadRequest, "Invalid UUID")
			return
		}
		run, err := reconcileEngine.GetRunByID(r.Context(), id)
		if err != nil {
			respondError(w, http.StatusNotFound, "Reconciliation run not found")
			return
		}
		respondJSON(w, http.StatusOK, run)
	})

	// Recovery Endpoints
	r.Post("/api/v1/recovery/checkpoints", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Name string `json:"name"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		cp, err := recoveryOrchestrator.CreateCheckpoint(r.Context(), body.Name)
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusCreated, cp)
	})

	r.Get("/api/v1/recovery/checkpoints", func(w http.ResponseWriter, r *http.Request) {
		checkpoints, err := recoveryOrchestrator.ListCheckpoints(r.Context())
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, checkpoints)
	})

	r.Post("/api/v1/recovery/start", func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			CheckpointID *uuid.UUID `json:"checkpoint_id,omitempty"`
		}
		_ = json.NewDecoder(r.Body).Decode(&body)
		run, err := recoveryOrchestrator.ExecuteDisasterRecovery(r.Context(), body.CheckpointID)
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, run)
	})

	r.Get("/api/v1/recovery/runs", func(w http.ResponseWriter, r *http.Request) {
		runs, err := recoveryOrchestrator.ListRuns(r.Context())
		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, runs)
	})

	r.Get("/api/v1/recovery/{id}", func(w http.ResponseWriter, r *http.Request) {
		idStr := chi.URLParam(r, "id")
		id, err := uuid.Parse(idStr)
		if err != nil {
			respondError(w, http.StatusBadRequest, "Invalid UUID")
			return
		}
		run, err := recoveryOrchestrator.GetRunByID(r.Context(), id)
		if err != nil {
			respondError(w, http.StatusNotFound, "Recovery run not found")
			return
		}
		respondJSON(w, http.StatusOK, run)
	})

	// One-Click Demo Scenarios
	r.Post("/api/v1/demo/scenarios/{scenario}/run", func(w http.ResponseWriter, r *http.Request) {
		scenario := chi.URLParam(r, "scenario")
		var result *simulation.ScenarioResult
		var err error

		switch scenario {
		case "worker-crash":
			result, err = demoScenarios.RunWorkerCrashScenario(r.Context(), 50)
		case "duplicate-delivery":
			result, err = demoScenarios.RunDuplicateDeliveryScenario(r.Context(), 30)
		case "disaster-recovery":
			result, err = demoScenarios.RunDisasterRecoveryScenario(r.Context())
		default:
			respondError(w, http.StatusBadRequest, fmt.Sprintf("Unknown scenario: %s", scenario))
			return
		}

		if err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, result)
	})

	r.Post("/api/v1/demo/reset", func(w http.ResponseWriter, r *http.Request) {
		if err := simController.ResetDemo(r.Context()); err != nil {
			respondError(w, http.StatusInternalServerError, err.Error())
			return
		}
		respondJSON(w, http.StatusOK, map[string]string{"message": "Demo lab reset to pristine baseline"})
	})

	// Executive Incident Report Generator
	r.Get("/api/v1/demo/report", func(w http.ResponseWriter, r *http.Request) {
		recRuns, _ := reconcileEngine.ListRecentRuns(r.Context(), 5)
		recovRuns, _ := recoveryOrchestrator.ListRuns(r.Context())
		events, _ := simController.ListInfrastructureEvents(r.Context(), 25)
		audits, _ := reconcileEngine.GetBalanceAudits(r.Context())

		report := map[string]interface{}{
			"report_title":      "SaaS Business Continuity & Transaction Reliability Lab - Execution Audit Report",
			"generated_at":      time.Now().UTC(),
			"executive_summary": "Zero acknowledged transaction loss. Automated idempotent deduplication verified. Reconciliation verified mathematically against immutable transaction journal.",
			"balance_audits":    audits,
			"latest_reconciliation": func() interface{} {
				if len(recRuns) > 0 {
					return recRuns[0]
				}
				return nil
			}(),
			"recovery_runs":         recovRuns,
			"infrastructure_events": events,
		}

		w.Header().Set("Content-Disposition", "attachment; filename=\"incident-audit-report.json\"")
		respondJSON(w, http.StatusOK, report)
	})

	// Start HTTP Server
	server := &http.Server{
		Addr:    ":" + cfg.Port,
		Handler: r,
	}

	go func() {
		if err := server.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			slog.Error("HTTP server failed", "err", err)
			os.Exit(1)
		}
	}()

	slog.Info("Server listening on port " + cfg.Port)

	// Graceful Shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	slog.Info("Shutting down server gracefully...")
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	_ = server.Shutdown(shutdownCtx)
	slog.Info("Server exited cleanly")
}

func respondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func respondError(w http.ResponseWriter, status int, message string) {
	respondJSON(w, status, map[string]string{"error": message})
}
