package sink

import (
	"context"
	"fmt"
	"io"
	"strings"

	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"github.com/abhimanyu840/HummingBird/storage/writer"
	"github.com/twmb/franz-go/pkg/kgo"
	"google.golang.org/protobuf/proto"
)

// Sink abstracts telemetry publication for standard (Kafka) and lite (direct) modes.
type Sink interface {
	Publish(ctx context.Context, env *ingestv1.Envelope) error
	Close() error
}

// Config configures which Sink implementation NewSink builds.
type Config struct {
	QueueBackend  string
	KafkaBrokers  []string
	KafkaTopic    string
	ClickHouseDSN string
	BatchWriter   *writer.BatchWriter
}

// NewSink selects KafkaSink when QueueBackend is "kafka" (or empty) and
// LiteSink when QueueBackend is "none".
func NewSink(ctx context.Context, cfg Config) (Sink, error) {
	backend := strings.ToLower(strings.TrimSpace(cfg.QueueBackend))
	if backend == "" {
		backend = "kafka"
	}

	switch backend {
	case "kafka":
		if len(cfg.KafkaBrokers) == 0 {
			cfg.KafkaBrokers = []string{"127.0.0.1:9092"}
		}
		topic := strings.TrimSpace(cfg.KafkaTopic)
		if topic == "" {
			topic = "hummingbird.metrics.v1"
		}
		client, err := kgo.NewClient(
			kgo.SeedBrokers(cfg.KafkaBrokers...),
			kgo.AllowAutoTopicCreation(),
		)
		if err != nil {
			return nil, fmt.Errorf("create Kafka producer: %w", err)
		}
		return &KafkaSink{
			client: client,
			topic:  topic,
		}, nil

	case "none":
		if cfg.BatchWriter != nil {
			return NewLiteSink(cfg.BatchWriter, nil), nil
		}
		conn, err := writer.OpenClickHouse(ctx, cfg.ClickHouseDSN)
		if err != nil {
			return nil, err
		}
		bw := writer.NewBatchWriter(writer.NewClickHouseInserter(conn))
		return NewLiteSink(bw, conn), nil

	default:
		return nil, fmt.Errorf("unsupported QUEUE_BACKEND %q (expected kafka or none)", cfg.QueueBackend)
	}
}

// KafkaSink publishes serialized Protobuf Envelope bytes to Kafka.
type KafkaSink struct {
	client *kgo.Client
	topic  string
}

func (k *KafkaSink) Publish(ctx context.Context, env *ingestv1.Envelope) error {
	if env == nil {
		return fmt.Errorf("cannot publish nil envelope")
	}
	payload, err := proto.Marshal(env)
	if err != nil {
		return fmt.Errorf("marshal envelope: %w", err)
	}

	rec := &kgo.Record{
		Topic: k.topic,
		Key:   []byte(env.GetTenantId() + ":" + env.GetHostId()),
		Value: payload,
	}
	if err := k.client.ProduceSync(ctx, rec).FirstErr(); err != nil {
		return fmt.Errorf("produce to Kafka topic %s: %w", k.topic, err)
	}
	return nil
}

func (k *KafkaSink) Close() error {
	if k.client != nil {
		k.client.Close()
	}
	return nil
}

// LiteSink writes Envelopes directly to storage/writer.BatchWriter without Kafka.
type LiteSink struct {
	writer *writer.BatchWriter
	closer io.Closer
}

// NewLiteSink constructs a LiteSink wrapping the given BatchWriter.
func NewLiteSink(bw *writer.BatchWriter, closer io.Closer) *LiteSink {
	return &LiteSink{writer: bw, closer: closer}
}

func (l *LiteSink) Publish(ctx context.Context, env *ingestv1.Envelope) error {
	if env == nil {
		return fmt.Errorf("cannot publish nil envelope")
	}
	_, err := l.writer.WriteEnvelopes(ctx, []*ingestv1.Envelope{env})
	return err
}

func (l *LiteSink) Close() error {
	if l.closer != nil {
		return l.closer.Close()
	}
	return nil
}
