package account

import (
	"context"
	"fmt"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/shopspring/decimal"
)

type Repository struct {
	db *infrastructure.DB
}

func NewRepository(db *infrastructure.DB) *Repository {
	return &Repository{db: db}
}

func (r *Repository) List(ctx context.Context) ([]Account, error) {
	rows, err := r.db.Pool.Query(ctx, `
		SELECT id, account_number, currency, balance, status, created_at, updated_at
		FROM accounts
		ORDER BY account_number ASC
	`)
	if err != nil {
		return nil, fmt.Errorf("failed listing accounts: %w", err)
	}
	defer rows.Close()

	var accounts []Account
	for rows.Next() {
		var acc Account
		if err := rows.Scan(
			&acc.ID,
			&acc.AccountNumber,
			&acc.Currency,
			&acc.Balance,
			&acc.Status,
			&acc.CreatedAt,
			&acc.UpdatedAt,
		); err != nil {
			return nil, fmt.Errorf("failed scanning account: %w", err)
		}
		accounts = append(accounts, acc)
	}
	return accounts, nil
}

func (r *Repository) GetByID(ctx context.Context, id uuid.UUID) (*Account, error) {
	var acc Account
	err := r.db.Pool.QueryRow(ctx, `
		SELECT id, account_number, currency, balance, status, created_at, updated_at
		FROM accounts
		WHERE id = $1
	`, id).Scan(
		&acc.ID,
		&acc.AccountNumber,
		&acc.Currency,
		&acc.Balance,
		&acc.Status,
		&acc.CreatedAt,
		&acc.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}
	return &acc, nil
}

// LockTwoAccountsForTransfer locks both accounts in deterministic ID order to prevent database deadlocks.
func (r *Repository) LockTwoAccountsForTransfer(ctx context.Context, tx pgx.Tx, idA, idB uuid.UUID) (*Account, *Account, error) {
	firstID, secondID := idA, idB
	if idA.String() > idB.String() {
		firstID, secondID = idB, idA
	}

	query := `
		SELECT id, account_number, currency, balance, status, created_at, updated_at
		FROM accounts
		WHERE id IN ($1, $2)
		ORDER BY id ASC
		FOR UPDATE
	`
	rows, err := tx.Query(ctx, query, firstID, secondID)
	if err != nil {
		return nil, nil, fmt.Errorf("failed acquiring row lock on accounts: %w", err)
	}
	defer rows.Close()

	accountsMap := make(map[uuid.UUID]*Account)
	for rows.Next() {
		var acc Account
		if err := rows.Scan(
			&acc.ID,
			&acc.AccountNumber,
			&acc.Currency,
			&acc.Balance,
			&acc.Status,
			&acc.CreatedAt,
			&acc.UpdatedAt,
		); err != nil {
			return nil, nil, fmt.Errorf("failed scanning locked account: %w", err)
		}
		accountsMap[acc.ID] = &acc
	}

	accA, okA := accountsMap[idA]
	accB, okB := accountsMap[idB]
	if !okA || !okB {
		return nil, nil, fmt.Errorf("one or both accounts not found during lock")
	}

	return accA, accB, nil
}

func (r *Repository) UpdateBalance(ctx context.Context, tx pgx.Tx, id uuid.UUID, newBalance decimal.Decimal) error {
	_, err := tx.Exec(ctx, `
		UPDATE accounts
		SET balance = $1, updated_at = $2
		WHERE id = $3
	`, newBalance, time.Now().UTC(), id)
	return err
}

func (r *Repository) Create(ctx context.Context, acc *Account) error {
	if acc.ID == uuid.Nil {
		acc.ID = uuid.New()
	}
	now := time.Now().UTC()
	acc.CreatedAt = now
	acc.UpdatedAt = now

	_, err := r.db.Pool.Exec(ctx, `
		INSERT INTO accounts (id, account_number, currency, balance, status, created_at, updated_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
	`, acc.ID, acc.AccountNumber, acc.Currency, acc.Balance, acc.Status, acc.CreatedAt, acc.UpdatedAt)
	return err
}
