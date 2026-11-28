package simulation

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/google/uuid"
)

type FailureControl struct {
	Key       string                 `json:"key"`
	Enabled   bool                   `json:"enabled"`
	Config    map[string]interface{} `json:"config"`
	UpdatedAt time.Time              `json:"updated_at"`
}

type Controller struct {
	db *infrastructure.DB
}

func NewController(db *infrastructure.DB) *Controller {
	return &Controller{db: db}
}

func (c *Controller) ListControls(ctx context.Context) ([]FailureControl, error) {
	rows, err := c.db.Pool.Query(ctx, `
		SELECT key, enabled, config, updated_at
		FROM simulation_controls
		ORDER BY key ASC
	`)
	if err != nil {
		return nil, fmt.Errorf("failed fetching simulation controls: %w", err)
	}
	defer rows.Close()

	var list []FailureControl
	for rows.Next() {
		var fc FailureControl
		var configBytes []byte
		if err := rows.Scan(&fc.Key, &fc.Enabled, &configBytes, &fc.UpdatedAt); err != nil {
			return nil, err
		}
		if len(configBytes) > 0 {
			_ = json.Unmarshal(configBytes, &fc.Config)
		}
		list = append(list, fc)
	}
	return list, nil
}

func (c *Controller) SetFailure(ctx context.Context, key string, enabled bool, config map[string]interface{}) error {
	configBytes, err := json.Marshal(config)
	if err != nil {
		configBytes = []byte("{}")
	}

	now := time.Now().UTC()
	_, err = c.db.Pool.Exec(ctx, `
		INSERT INTO simulation_controls (key, enabled, config, updated_at)
		VALUES ($1, $2, $3, $4)
		ON CONFLICT (key) DO UPDATE
		SET enabled = EXCLUDED.enabled, config = EXCLUDED.config, updated_at = EXCLUDED.updated_at
	`, key, enabled, configBytes, now)
	if err != nil {
		return fmt.Errorf("failed setting failure state: %w", err)
	}

	severity := "INFO"
	if enabled {
		severity = "WARNING"
	}

	// Audit in infrastructure_events
	desc := fmt.Sprintf("Failure simulation '%s' toggled to %v", key, enabled)
	_, _ = c.db.Pool.Exec(ctx, `
		INSERT INTO infrastructure_events (id, component, event_type, severity, description, created_at)
		VALUES ($1, 'FailureInjector', 'FAILURE_TOGGLED', $2, $3, $4)
	`, uuid.New(), severity, desc, now)

	slog.Info("Simulation failure toggled", "key", key, "enabled", enabled)
	return nil
}

// InjectDiscrepancy deliberately introduces an intentional anomaly so auditors can verify
// that the Reconciliation Engine truly detects real errors instead of showing fake hardcoded zeroes.
func (c *Controller) InjectDiscrepancy(ctx context.Context) error {
	// Artificially modify one account balance by Rp 150,000 without a corresponding transaction
	_, err := c.db.Pool.Exec(ctx, `
		UPDATE accounts
		SET balance = balance + 150000.0000
		WHERE account_number = 'ACC-CORP-ALPHA-1001'
	`)
	if err != nil {
		return fmt.Errorf("failed injecting discrepancy: %w", err)
	}

	_, _ = c.db.Pool.Exec(ctx, `
		INSERT INTO infrastructure_events (id, component, event_type, severity, description, created_at)
		VALUES ($1, 'FailureInjector', 'ARTIFICIAL_DISCREPANCY_INJECTED', 'CRITICAL', 
		        'Injected Rp 150,000 artificial discrepancy into ACC-CORP-ALPHA-1001 for reconciliation verification', NOW())
	`, uuid.New())

	slog.Warn("SIMULATION: Injected deliberate discrepancy of Rp 150,000 into ACC-CORP-ALPHA-1001")
	return nil
}

// ResetDemo cleans all runtime transactions and restores demo baseline
func (c *Controller) ResetDemo(ctx context.Context) error {
	tx, err := c.db.Pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	// Clean transactions and operational tables
	_, _ = tx.Exec(ctx, `TRUNCATE TABLE reconciliation_items, reconciliation_runs CASCADE`)
	_, _ = tx.Exec(ctx, `TRUNCATE TABLE processed_messages CASCADE`)
	_, _ = tx.Exec(ctx, `TRUNCATE TABLE transaction_journal CASCADE`)
	_, _ = tx.Exec(ctx, `TRUNCATE TABLE outbox_events CASCADE`)
	_, _ = tx.Exec(ctx, `TRUNCATE TABLE transactions CASCADE`)
	_, _ = tx.Exec(ctx, `TRUNCATE TABLE recovery_runs CASCADE`)
	_, _ = tx.Exec(ctx, `TRUNCATE TABLE backup_checkpoints CASCADE`)

	// Reset accounts to baseline
	_, _ = tx.Exec(ctx, `
		UPDATE accounts SET balance = 10000000.0000, updated_at = NOW() WHERE account_number = 'ACC-CORP-ALPHA-1001';
		UPDATE accounts SET balance = 5000000.0000, updated_at = NOW() WHERE account_number = 'ACC-CORP-BETA-2002';
		UPDATE accounts SET balance = 50000000.0000, updated_at = NOW() WHERE account_number = 'ACC-SETTLEMENT-3003';
		UPDATE accounts SET balance = 25000000.0000, updated_at = NOW() WHERE account_number = 'ACC-ESCROW-4004';
	`)

	// Reset all failure simulation toggles to FALSE
	_, _ = tx.Exec(ctx, `
		UPDATE simulation_controls SET enabled = FALSE, updated_at = NOW();
	`)

	// Record audit event
	_, _ = tx.Exec(ctx, `
		INSERT INTO infrastructure_events (id, component, event_type, severity, description, created_at)
		VALUES ($1, 'SystemAdmin', 'DEMO_ENVIRONMENT_RESET', 'INFO', 'Demo environment successfully reset to pristine baseline', NOW())
	`, uuid.New())

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("failed committing reset: %w", err)
	}

	slog.Info("DEMO ENVIRONMENT HAS BEEN RESET TO CLEAN BASELINE")
	return nil
}

func (c *Controller) ListInfrastructureEvents(ctx context.Context, limit int) ([]map[string]interface{}, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	rows, err := c.db.Pool.Query(ctx, `
		SELECT id, component, event_type, severity, description, created_at
		FROM infrastructure_events
		ORDER BY created_at DESC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var events []map[string]interface{}
	for rows.Next() {
		var id uuid.UUID
		var comp, evType, sev, desc string
		var created time.Time
		if err := rows.Scan(&id, &comp, &evType, &sev, &desc, &created); err != nil {
			return nil, err
		}
		events = append(events, map[string]interface{}{
			"id":          id.String(),
			"component":   comp,
			"event_type":  evType,
			"severity":    sev,
			"description": desc,
			"created_at":  created,
		})
	}
	return events, nil
}
