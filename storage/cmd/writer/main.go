package main

import (
	"context"
	"log"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"github.com/abhimanyu840/HummingBird/storage/writer"
	"github.com/twmb/franz-go/pkg/kgo"
	"google.golang.org/protobuf/proto"
)

const (
	maxBatchRecords = 500
	pollWindow      = 1 * time.Second
)

func main() {
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	brokersEnv := envOrDefault("HUMMINGBIRD_KAFKA_BROKERS", "127.0.0.1:9092")
	topic := envOrDefault("HUMMINGBIRD_KAFKA_TOPIC", "hummingbird.metrics.v1")
	group := envOrDefault("HUMMINGBIRD_KAFKA_GROUP", "hummingbird-writer-v1")
	chDSN := envOrDefault("HUMMINGBIRD_CH_DSN", "clickhouse://default:dev_ch_pw@127.0.0.1:9000/hummingbird")

	conn, err := writer.OpenClickHouse(ctx, chDSN)
	if err != nil {
		log.Fatalf("connect ClickHouse: %v", err)
	}
	defer conn.Close()

	bw := writer.NewBatchWriter(writer.NewClickHouseInserter(conn))

	brokers := strings.Split(brokersEnv, ",")
	client, err := kgo.NewClient(
		kgo.SeedBrokers(brokers...),
		kgo.ConsumerGroup(group),
		kgo.ConsumeTopics(topic),
		kgo.DisableAutoCommit(),
	)
	if err != nil {
		log.Fatalf("create Kafka consumer: %v", err)
	}
	defer client.Close()

	log.Printf("storage writer started (brokers=%s topic=%s group=%s)", brokersEnv, topic, group)

	for {
		if ctx.Err() != nil {
			log.Printf("storage writer shutting down")
			return
		}

		pollCtx, pollCancel := context.WithTimeout(ctx, pollWindow)
		fetches := client.PollRecords(pollCtx, maxBatchRecords)
		pollCancel()

		if fetches.IsClientClosed() {
			return
		}
		if errs := fetches.Errors(); len(errs) > 0 {
			for _, fe := range errs {
				if fe.Err == context.DeadlineExceeded || fe.Err == context.Canceled {
					continue
				}
				log.Printf("kafka fetch error topic=%s partition=%d: %v", fe.Topic, fe.Partition, fe.Err)
			}
		}

		var envs []*ingestv1.Envelope
		fetches.EachRecord(func(rec *kgo.Record) {
			var env ingestv1.Envelope
			if err := proto.Unmarshal(rec.Value, &env); err != nil {
				log.Printf("skip malformed protobuf record offset=%d: %v", rec.Offset, err)
				return
			}
			envs = append(envs, &env)
		})

		if len(envs) == 0 {
			continue
		}

		inserted, err := bw.WriteEnvelopes(ctx, envs)
		if err != nil {
			log.Printf("ClickHouse write failed (offsets not committed): %v", err)
			continue
		}

		if err := client.CommitUncommittedOffsets(ctx); err != nil {
			log.Printf("commit Kafka offsets failed: %v", err)
			continue
		}
		log.Printf("flushed %d samples from %d envelopes to ClickHouse", inserted, len(envs))
	}
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}
