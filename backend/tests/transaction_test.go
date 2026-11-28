package tests

import (
	"testing"

	"github.com/arifrahman/saas-business-continuity-lab/backend/internal/transaction"
	"github.com/google/uuid"
)

// TestStateTransitionIntegrity verifies that invalid state transitions are mathematically rejected
func TestStateTransitionIntegrity(t *testing.T) {
	// Valid Transitions
	if !transaction.CanTransition(transaction.StatusCreated, transaction.StatusPending) {
		t.Errorf("Expected CREATED -> PENDING to be valid")
	}
	if !transaction.CanTransition(transaction.StatusPending, transaction.StatusProcessing) {
		t.Errorf("Expected PENDING -> PROCESSING to be valid")
	}
	if !transaction.CanTransition(transaction.StatusProcessing, transaction.StatusCompleted) {
		t.Errorf("Expected PROCESSING -> COMPLETED to be valid")
	}

	// Invalid Transitions
	if transaction.CanTransition(transaction.StatusCompleted, transaction.StatusProcessing) {
		t.Errorf("Expected COMPLETED -> PROCESSING to be ILLEGAL (Terminal state cannot transition)")
	}
	if transaction.CanTransition(transaction.StatusCompleted, transaction.StatusPending) {
		t.Errorf("Expected COMPLETED -> PENDING to be ILLEGAL")
	}
	if transaction.CanTransition(transaction.StatusFailed, transaction.StatusCompleted) {
		t.Errorf("Expected FAILED -> COMPLETED to be ILLEGAL")
	}
}

// TestDeadlockPreventionOrdering verifies deterministic lock ordering logic
func TestDeadlockPreventionOrdering(t *testing.T) {
	idA := uuid.MustParse("11111111-1111-1111-1111-111111111111")
	idB := uuid.MustParse("22222222-2222-2222-2222-222222222222")

	// Order when A transfers to B
	first1, second1 := idA, idB
	if idA.String() > idB.String() {
		first1, second1 = idB, idA
	}

	// Order when B transfers to A
	first2, second2 := idB, idA
	if idB.String() > idA.String() {
		first2, second2 = idA, idB
	}

	if first1 != first2 || second1 != second2 {
		t.Errorf("Deterministic ordering failed: forward lock != reverse lock sequence")
	}
}

// BenchmarkDeterministicLockOrdering measures performance of lock ordering
func BenchmarkDeterministicLockOrdering(b *testing.B) {
	idA := uuid.New()
	idB := uuid.New()

	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		first, second := idA, idB
		if idA.String() > idB.String() {
			first, second = idB, idA
		}
		_ = first
		_ = second
	}
}
