package ratelimit

import (
	"context"
	"sync"
	"time"

	"golang.org/x/time/rate"
)

// TargetLimiter enforces per-target token-bucket rate limits and computes
// bounded exponential backoff durations on poll failures.
type TargetLimiter struct {
	mu          sync.Mutex
	limiters    map[string]*rate.Limiter
	rps         rate.Limit
	burst       int
	baseBackoff time.Duration
	maxBackoff  time.Duration
}

// NewTargetLimiter constructs a TargetLimiter with the given requests-per-second,
// burst capacity, and exponential backoff bounds.
func NewTargetLimiter(rps float64, burst int, baseBackoff, maxBackoff time.Duration) *TargetLimiter {
	if rps <= 0 {
		rps = 1
	}
	if burst <= 0 {
		burst = 1
	}
	if baseBackoff <= 0 {
		baseBackoff = 500 * time.Millisecond
	}
	if maxBackoff < baseBackoff {
		maxBackoff = baseBackoff
	}
	return &TargetLimiter{
		limiters:    make(map[string]*rate.Limiter),
		rps:         rate.Limit(rps),
		burst:       burst,
		baseBackoff: baseBackoff,
		maxBackoff:  maxBackoff,
	}
}

func (l *TargetLimiter) limiterFor(key string) *rate.Limiter {
	l.mu.Lock()
	defer l.mu.Unlock()
	if lim, ok := l.limiters[key]; ok {
		return lim
	}
	lim := rate.NewLimiter(l.rps, l.burst)
	l.limiters[key] = lim
	return lim
}

// Wait blocks until a token is available for key or ctx is canceled.
func (l *TargetLimiter) Wait(ctx context.Context, key string) error {
	return l.limiterFor(key).Wait(ctx)
}

// Allow reports whether an immediate token is available for key.
func (l *TargetLimiter) Allow(key string) bool {
	return l.limiterFor(key).Allow()
}

// Backoff returns a bounded exponential backoff duration for the given zero-based attempt.
func (l *TargetLimiter) Backoff(attempt int) time.Duration {
	if attempt <= 0 {
		return l.baseBackoff
	}
	d := l.baseBackoff
	for i := 0; i < attempt; i++ {
		if d >= l.maxBackoff/2 {
			return l.maxBackoff
		}
		d *= 2
	}
	if d > l.maxBackoff {
		return l.maxBackoff
	}
	return d
}
