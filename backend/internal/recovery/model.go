package recovery

import (
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

type Run struct {
	ID           uuid.UUID              `json:"id"`
	RecoveryType string                 `json:"recovery_type"`
	Status       string                 `json:"status"`
	StartedAt    time.Time              `json:"started_at"`
	CompletedAt  *time.Time             `json:"completed_at,omitempty"`
	RTOSeconds   decimal.Decimal        `json:"rto_seconds"`
	RPOSeconds   decimal.Decimal        `json:"rpo_seconds"`
	Metadata     map[string]interface{} `json:"metadata"`
}

type BackupCheckpoint struct {
	ID           uuid.UUID              `json:"id"`
	Name         string                 `json:"name"`
	SnapshotData map[string]interface{} `json:"snapshot_data"`
	CreatedAt    time.Time              `json:"created_at"`
}
