package idempotency

import (
	"context"
	"fmt"
	"time"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/infrastructure"
)

type Manager struct {
	redis *infrastructure.RedisClient
}

func NewManager(redis *infrastructure.RedisClient) *Manager {
	return &Manager{redis: redis}
}

// LockKey attempts to lock an idempotency key during request processing to prevent concurrent race conditions.
func (m *Manager) LockKey(ctx context.Context, key string, ttl time.Duration) (bool, error) {
	if m.redis == nil {
		return true, nil
	}
	return m.redis.AcquireLock(ctx, fmt.Sprintf("idempotency:%s", key), ttl)
}

func (m *Manager) ReleaseKey(ctx context.Context, key string) error {
	if m.redis == nil {
		return nil
	}
	return m.redis.ReleaseLock(ctx, fmt.Sprintf("idempotency:%s", key))
}
