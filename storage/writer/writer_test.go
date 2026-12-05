package writer

import (
	"context"
	"testing"
	"time"

	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"github.com/google/uuid"
	"google.golang.org/protobuf/types/known/timestamppb"
)

type recordedSeries struct {
	TenantID   uuid.UUID
	SeriesID   uuid.UUID
	HostID     string
	MetricName string
	Unit       string
	Kind       string
	Labels     map[string]string
	UpdatedAt  time.Time
}

type recordedSample struct {
	TenantID     uuid.UUID
	SeriesID     uuid.UUID
	Timestamp    time.Time
	Value        float64
	CounterValue uint64
}

type mockInserter struct {
	series  []recordedSeries
	samples []recordedSample
	err     error
}

func (m *mockInserter) InsertSeries(_ context.Context, rows []SeriesRow) error {
	if m.err != nil {
		return m.err
	}
	for _, r := range rows {
		m.series = append(m.series, recordedSeries{
			TenantID:   r.TenantID,
			SeriesID:   r.SeriesID,
			HostID:     r.HostID,
			MetricName: r.MetricName,
			Unit:       r.Unit,
			Kind:       r.Kind,
			Labels:     r.Labels,
			UpdatedAt:  r.UpdatedAt,
		})
	}
	return nil
}

func (m *mockInserter) InsertSamples(_ context.Context, rows []SampleRow) error {
	if m.err != nil {
		return m.err
	}
	for _, r := range rows {
		m.samples = append(m.samples, recordedSample{
			TenantID:     r.TenantID,
			SeriesID:     r.SeriesID,
			Timestamp:    r.Timestamp,
			Value:        r.Value,
			CounterValue: r.CounterValue,
		})
	}
	return nil
}

func TestComputeSeriesIDDeterministic(t *testing.T) {
	labelsA := map[string]string{"cpu": "0", "mode": "user", "env": "prod"}
	labelsB := map[string]string{"env": "prod", "cpu": "0", "mode": "user"}

	id1 := ComputeSeriesID("00000000-0000-0000-0000-000000000001", "host-1", "system.cpu.utilization", labelsA)
	id2 := ComputeSeriesID("00000000-0000-0000-0000-000000000001", "host-1", "system.cpu.utilization", labelsB)
	if id1 != id2 {
		t.Fatalf("expected deterministic UUID, got %s != %s", id1, id2)
	}

	idDiff := ComputeSeriesID("00000000-0000-0000-0000-000000000001", "host-2", "system.cpu.utilization", labelsA)
	if id1 == idDiff {
		t.Fatalf("expected different series_id for different host_id, got %s", id1)
	}
}

func TestBatchWriterWriteEnvelopesDeduplicatesSeries(t *testing.T) {
	mock := &mockInserter{}
	bw := NewBatchWriter(mock)

	ts := time.Date(2026, 12, 5, 10, 0, 0, 0, time.UTC)
	env := &ingestv1.Envelope{
		TenantId:      "00000000-0000-0000-0000-000000000001",
		HostId:        "dev-host-01",
		SchemaVersion: 1,
		SentAt:        timestamppb.New(ts),
		Payload: &ingestv1.Envelope_Metrics{
			Metrics: &ingestv1.MetricBatch{
				Samples: []*ingestv1.MetricSample{
					{
						MetricName: "system.cpu.utilization",
						Unit:       "1",
						Kind:       ingestv1.MetricKind_METRIC_KIND_GAUGE,
						Labels:     map[string]string{"state": "active"},
						Timestamp:  timestamppb.New(ts),
						Value:      0.42,
					},
				},
			},
		},
	}

	n, err := bw.WriteEnvelopes(context.Background(), []*ingestv1.Envelope{env})
	if err != nil {
		t.Fatalf("first WriteEnvelopes failed: %v", err)
	}
	if n != 1 {
		t.Fatalf("got sample count %d, want 1", n)
	}
	if len(mock.series) != 1 || len(mock.samples) != 1 {
		t.Fatalf("got series=%d samples=%d, want 1 and 1", len(mock.series), len(mock.samples))
	}

	// Second write of the same series should skip metrics_series insertion.
	n, err = bw.WriteEnvelopes(context.Background(), []*ingestv1.Envelope{env})
	if err != nil {
		t.Fatalf("second WriteEnvelopes failed: %v", err)
	}
	if n != 1 {
		t.Fatalf("got sample count %d, want 1", n)
	}
	if len(mock.series) != 1 {
		t.Fatalf("expected cached series to be skipped, got %d series inserts", len(mock.series))
	}
	if len(mock.samples) != 2 {
		t.Fatalf("expected 2 sample inserts, got %d", len(mock.samples))
	}
}

func TestBatchWriterInvalidTenantUUID(t *testing.T) {
	mock := &mockInserter{}
	bw := NewBatchWriter(mock)

	env := &ingestv1.Envelope{
		TenantId: "not-a-uuid",
		HostId:   "dev-host-01",
		Payload: &ingestv1.Envelope_Metrics{
			Metrics: &ingestv1.MetricBatch{
				Samples: []*ingestv1.MetricSample{
					{MetricName: "system.cpu.utilization", Value: 0.5},
				},
			},
		},
	}

	if _, err := bw.WriteEnvelopes(context.Background(), []*ingestv1.Envelope{env}); err == nil {
		t.Fatal("expected error for invalid tenant_id UUID, got nil")
	}
}
