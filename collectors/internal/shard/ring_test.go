package shard

import (
	"fmt"
	"testing"
)

func TestOwnsTarget_DeterministicAndExclusive(t *testing.T) {
	t.Parallel()

	const shardCount = 5
	counts := make([]int, shardCount)

	for i := 0; i < 200; i++ {
		tenant := fmt.Sprintf("tenant-%d", i%3)
		site := fmt.Sprintf("site-%d", i%4)
		target := fmt.Sprintf("target-%d", i)

		owners := 0
		assigned := -1
		for s := 0; s < shardCount; s++ {
			if OwnsTarget(tenant, site, target, s, shardCount) {
				owners++
				assigned = s
			}
		}
		if owners != 1 {
			t.Fatalf("target %s owned by %d shards, want exactly 1", target, owners)
		}
		// Verify determinism on repeated call.
		if !OwnsTarget(tenant, site, target, assigned, shardCount) {
			t.Fatalf("non-deterministic shard assignment for %s", target)
		}
		counts[assigned]++
	}

	for s, c := range counts {
		if c == 0 {
			t.Fatalf("shard %d received 0 targets out of 200", s)
		}
	}
}

func TestOwnsTarget_InvalidBounds(t *testing.T) {
	t.Parallel()

	if OwnsTarget("t1", "s1", "h1", 0, 0) {
		t.Fatal("expected false for shardCount=0")
	}
	if OwnsTarget("t1", "s1", "h1", -1, 3) {
		t.Fatal("expected false for shardIndex=-1")
	}
	if OwnsTarget("t1", "s1", "h1", 3, 3) {
		t.Fatal("expected false for shardIndex==shardCount")
	}
}
