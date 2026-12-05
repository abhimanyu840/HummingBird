package main

import (
	"testing"
	"time"
)

func TestBuildHostIdentities(t *testing.T) {
	tenants := []string{
		"00000000-0000-0000-0000-000000000001",
		"00000000-0000-0000-0000-000000000002",
	}

	hosts := BuildHostIdentities(1000, tenants)
	if len(hosts) != 1000 {
		t.Fatalf("expected 1000 hosts, got %d", len(hosts))
	}

	seenHosts := make(map[string]struct{}, 1000)
	tenantCounts := make(map[string]int, 2)
	for _, h := range hosts {
		if _, dup := seenHosts[h.HostID]; dup {
			t.Fatalf("duplicate host_id %q", h.HostID)
		}
		seenHosts[h.HostID] = struct{}{}
		tenantCounts[h.TenantID]++
	}

	if tenantCounts[tenants[0]] != 500 || tenantCounts[tenants[1]] != 500 {
		t.Fatalf("expected 500/500 tenant split, got %+v", tenantCounts)
	}
}

func TestBuildMetricBatchEnvelope(t *testing.T) {
	ts := time.Unix(1796472000, 0).UTC()
	env := BuildMetricBatchEnvelope("00000000-0000-0000-0000-000000000001", "load-host-0001", 100, ts)
	if env.GetTenantId() != "00000000-0000-0000-0000-000000000001" {
		t.Fatalf("unexpected tenant_id: %q", env.GetTenantId())
	}
	if env.GetHostId() != "load-host-0001" {
		t.Fatalf("unexpected host_id: %q", env.GetHostId())
	}
	mb := env.GetMetrics()
	if mb == nil {
		t.Fatal("expected MetricBatch payload, got nil")
	}
	if len(mb.GetSamples()) != 100 {
		t.Fatalf("expected 100 samples, got %d", len(mb.GetSamples()))
	}
	if mb.GetSamples()[0].GetMetricName() != "system.cpu.utilization" {
		t.Fatalf("unexpected metric_name: %q", mb.GetSamples()[0].GetMetricName())
	}
}

func TestComputeMetricsRate(t *testing.T) {
	rate := ComputeMetricsRate(100_000, 1500*time.Millisecond)
	if rate < 66_000 || rate > 67_000 {
		t.Fatalf("expected ~66666.67 metrics/sec, got %.2f", rate)
	}
	if err := CheckScaleSLO(rate, 50_000, 100_000, 100_000); err != nil {
		t.Fatalf("expected SLO pass, got %v", err)
	}
	if err := CheckScaleSLO(49_999, 50_000, 100_000, 100_000); err == nil {
		t.Fatal("expected SLO failure when rate < 50,000")
	}
	if err := CheckScaleSLO(60_000, 50_000, 100_000, 99_999); err == nil {
		t.Fatal("expected SLO failure when chDelta != acceptedCount")
	}
}

func TestComputeLatencyPercentiles(t *testing.T) {
	samples := make([]time.Duration, 100)
	for i := 0; i < 100; i++ {
		samples[i] = time.Duration(100-i) * time.Millisecond
	}
	p50, p95, p99 := ComputeLatencyPercentiles(samples)
	if p50 != 50*time.Millisecond {
		t.Fatalf("expected p50=50ms, got %s", p50)
	}
	if p95 != 95*time.Millisecond {
		t.Fatalf("expected p95=95ms, got %s", p95)
	}
	if p99 != 99*time.Millisecond {
		t.Fatalf("expected p99=99ms, got %s", p99)
	}

	p50Empty, p95Empty, p99Empty := ComputeLatencyPercentiles(nil)
	if p50Empty != 0 || p95Empty != 0 || p99Empty != 0 {
		t.Fatalf("expected 0 percentiles for empty slice, got %s %s %s", p50Empty, p95Empty, p99Empty)
	}
}

func TestComputeDropRate(t *testing.T) {
	if got := ComputeDropRate(0, 0); got != 0.0 {
		t.Fatalf("expected 0.0 for attempted=0, got %f", got)
	}
	if got := ComputeDropRate(1000, 0); got != 0.0 {
		t.Fatalf("expected 0.0 for dropped=0, got %f", got)
	}
	if got := ComputeDropRate(1000, 5); got != 0.005 {
		t.Fatalf("expected 0.005, got %f", got)
	}
}

func TestCheckSoakSLO(t *testing.T) {
	if err := CheckSoakSLO(495_000, 500_000, 0.0005, 0.001); err != nil {
		t.Fatalf("expected soak SLO pass within 5%% tolerance, got %v", err)
	}
	if err := CheckSoakSLO(500_000, 500_000, 0.002, 0.001); err == nil {
		t.Fatal("expected soak SLO failure when dropRate > maxDropRate")
	}
	if err := CheckSoakSLO(400_000, 500_000, 0.0, 0.001); err == nil {
		t.Fatal("expected soak SLO failure when sustainedRPS is below target tolerance")
	}
}
