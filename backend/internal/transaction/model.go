package transaction

import (
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/shopspring/decimal"
)

const (
	StatusCreated      = "CREATED"
	StatusPending      = "PENDING"
	StatusProcessing   = "PROCESSING"
	StatusCompleted    = "COMPLETED"
	StatusFailed       = "FAILED"
	StatusRetrying     = "RETRYING"
	StatusDeadLettered = "DEAD_LETTERED"
	StatusCancelled    = "CANCELLED"
)

var (
	ErrInvalidStateTransition = errors.New("invalid transaction state transition")
	ErrTransactionNotFound    = errors.New("transaction not found")
	ErrInsufficientBalance    = errors.New("insufficient balance in source account")
	ErrAccountNotActive       = errors.New("one or both accounts are not active")
	ErrCurrencyMismatch       = errors.New("currency mismatch between accounts or transaction")
	ErrDuplicateIdempotency   = errors.New("duplicate transaction with different payload detected")
	ErrSameAccountTransfer    = errors.New("source and destination account cannot be identical")
	ErrInvalidAmount          = errors.New("transfer amount must be strictly greater than zero")
)

type Transaction struct {
	ID                   uuid.UUID       `json:"id"`
	IdempotencyKey       string          `json:"idempotency_key"`
	SourceAccountID      uuid.UUID       `json:"source_account_id"`
	DestinationAccountID uuid.UUID       `json:"destination_account_id"`
	Amount               decimal.Decimal `json:"amount"`
	Currency             string          `json:"currency"`
	Status               string          `json:"status"`
	FailureReason        *string         `json:"failure_reason,omitempty"`
	CreatedAt            time.Time       `json:"created_at"`
	UpdatedAt            time.Time       `json:"updated_at"`
}

type CreateTransferRequest struct {
	IdempotencyKey       string          `json:"idempotency_key"`
	SourceAccountID      uuid.UUID       `json:"source_account_id"`
	DestinationAccountID uuid.UUID       `json:"destination_account_id"`
	Amount               decimal.Decimal `json:"amount"`
	Currency             string          `json:"currency"`
}

// CanTransition validates explicit state transitions for financial durability.
func CanTransition(from, to string) bool {
	switch from {
	case StatusCreated:
		return to == StatusPending || to == StatusCancelled
	case StatusPending:
		return to == StatusProcessing || to == StatusCancelled
	case StatusProcessing:
		return to == StatusCompleted || to == StatusFailed || to == StatusRetrying || to == StatusDeadLettered
	case StatusRetrying:
		return to == StatusProcessing || to == StatusDeadLettered || to == StatusFailed
	case StatusDeadLettered:
		return to == StatusRetrying || to == StatusCancelled
	case StatusCompleted, StatusFailed, StatusCancelled:
		// Terminal states cannot transition further
		return false
	default:
		return false
	}
}
