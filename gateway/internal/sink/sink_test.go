package sink

import (
	"context"
	"testing"

	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"github.com/abhimanyu840/HummingBird/storage/writer"
)

type noopInserter struct{}

func (noopInserter) InsertSeries(context.Context, []writer.SeriesRow) error  { return nil }
func (noopInserter) InsertSamples(context.Context, []writer.SampleRow) error { return nil }
func (noopInserter) InsertLogs(context.Context, []writer.LogRow) error       { return nil }
func (noopInserter) InsertEvents(context.Context, []writer.EventRow) error   { return nil }

func TestNewSinkSelectsBackend(t *testing.T) {
	t.Run("kafka backend", func(t *testing.T) {
		s, err := NewSink(context.Background(), Config{
			QueueBackend: "kafka",
			KafkaBrokers: []string{"127.0.0.1:9092"},
			KafkaTopic:   "hummingbird.metrics.v1",
		})
		if err != nil {
			t.Fatalf("NewSink(kafka) failed: %v", err)
		}
		defer s.Close()

		if _, ok := s.(*KafkaSink); !ok {
			t.Fatalf("expected *KafkaSink, got %T", s)
		}
	})

	t.Run("none backend selects LiteSink", func(t *testing.T) {
		bw := writer.NewBatchWriter(noopInserter{})
		s, err := NewSink(context.Background(), Config{
			QueueBackend: "none",
			BatchWriter:  bw,
		})
		if err != nil {
			t.Fatalf("NewSink(none) failed: %v", err)
		}
		defer s.Close()

		if _, ok := s.(*LiteSink); !ok {
			t.Fatalf("expected *LiteSink, got %T", s)
		}
	})

	t.Run("unknown backend returns error", func(t *testing.T) {
		if _, err := NewSink(context.Background(), Config{QueueBackend: "rabbitmq"}); err == nil {
			t.Fatal("expected error for unknown queue backend, got nil")
		}
	})
}

func TestLiteSinkPublish(t *testing.T) {
	bw := writer.NewBatchWriter(noopInserter{})
	ls := NewLiteSink(bw, nil)

	err := ls.Publish(context.Background(), &ingestv1.Envelope{
		TenantId: "00000000-0000-0000-0000-000000000001",
		HostId:   "dev-host-01",
		Payload: &ingestv1.Envelope_Metrics{
			Metrics: &ingestv1.MetricBatch{
				Samples: []*ingestv1.MetricSample{
					{MetricName: "system.cpu.utilization", Value: 0.25},
				},
			},
		},
	})
	if err != nil {
		t.Fatalf("LiteSink.Publish failed: %v", err)
	}
}

func TestKafkaSinkTopicRouting(t *testing.T) {
	ks := &KafkaSink{topic: TopicMetrics}

	cases := []struct {
		name string
		env  *ingestv1.Envelope
		want string
	}{
		{
			name: "metrics",
			env:  &ingestv1.Envelope{Payload: &ingestv1.Envelope_Metrics{Metrics: &ingestv1.MetricBatch{}}},
			want: TopicMetrics,
		},
		{
			name: "logs",
			env:  &ingestv1.Envelope{Payload: &ingestv1.Envelope_Logs{Logs: &ingestv1.LogBatch{}}},
			want: TopicLogs,
		},
		{
			name: "events",
			env:  &ingestv1.Envelope{Payload: &ingestv1.Envelope_Events{Events: &ingestv1.EventBatch{}}},
			want: TopicEvents,
		},
		{
			name: "heartbeat",
			env:  &ingestv1.Envelope{Payload: &ingestv1.Envelope_Heartbeat{Heartbeat: &ingestv1.Heartbeat{}}},
			want: TopicEvents,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, err := ks.TopicForEnvelope(tc.env)
			if err != nil {
				t.Fatalf("TopicForEnvelope(%s) error: %v", tc.name, err)
			}
			if got != tc.want {
				t.Fatalf("got topic %q, want %q", got, tc.want)
			}
		})
	}
}
