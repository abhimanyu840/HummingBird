package shard

import "hash/fnv"

// ShardForTarget returns the deterministic FNV-1a shard index in [0, shardCount)
// for (tenantID, siteID, targetID), or -1 if shardCount <= 0.
func ShardForTarget(tenantID, siteID, targetID string, shardCount int) int {
	if shardCount <= 0 {
		return -1
	}
	h := fnv.New64a()
	_, _ = h.Write([]byte(tenantID))
	_, _ = h.Write([]byte{0})
	_, _ = h.Write([]byte(siteID))
	_, _ = h.Write([]byte{0})
	_, _ = h.Write([]byte(targetID))
	return int(h.Sum64() % uint64(shardCount))
}

// OwnsTarget returns true iff shardIndex owns (tenantID, siteID, targetID)
// among shardCount total shards.
func OwnsTarget(tenantID, siteID, targetID string, shardIndex, shardCount int) bool {
	if shardCount <= 0 || shardIndex < 0 || shardIndex >= shardCount {
		return false
	}
	return ShardForTarget(tenantID, siteID, targetID, shardCount) == shardIndex
}
