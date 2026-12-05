package ratelimit

import (
	"context"
	"testing"
	"time"
)

func TestTargetLimiter_RateAndBackoff(t *testing.T) {
	t.Parallel()

	lim := NewTargetLimiter(5, 2, 100*time.Millisecond, 1*time.Second)

	// Burst of 2 should succeed immediately for a target key.
	if !lim.Allow("t1:router-1") {
		t.Fatal("expected first token to be allowed")
	}
	if !lim.Allow("t1:router-1") {
		t.Fatal("expected second burst token to be allowed")
	}
	if lim.Allow("t1:router-1") {
		t.Fatal("expected third immediate token to be rate-limited")
	}

	// Independent target key should still have its own burst.
	if !lim.Allow("t1:router-2") {
		t.Fatal("expected independent key to be allowed")
	}

	// Context cancellation should abort Wait promptly.
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Millisecond)
	defer cancel()
	if err := lim.Wait(ctx, "t1:router-1"); err == nil {
		t.Fatal("expected Wait to fail on short deadline after burst exhausted")
	}

	// Exponential backoff should double and cap at maxBackoff.
	if got := lim.Backoff(0); got != 100*time.Millisecond {
		t.Fatalf("Backoff(0) = %v, want 100ms", got)
	}
	if got := lim.Backoff(1); got != 200*time.Millisecond {
		t.Fatalf("Backoff(1) = %v, want 200ms", got)
	}
	if got := lim.Backoff(10); got != 1*time.Second {
		t.Fatalf("Backoff(10) = %v, want 1s cap", got)
	}
}
