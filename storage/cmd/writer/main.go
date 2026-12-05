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
	maxBatchRecords = 50
	pollWindow      = 1 * time.Second
)

func main() {
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	brokersEnv := envOrDefault("HUMMINGBIRD_KAFKA_BROKERS", "127.0.0.1:9092")
	topicsEnv := envOrDefault("HUMMINGBIRD_KAFKA_TOPICS", os.Getenv("HUMMINGBIRD_KAFKA_TOPIC"))
	if topicsEnv == "" {
		topicsEnv = "hummingbird.metrics.v1,hummingbird.logs.v1,hummingbird.events.v1"
	}
	var topics []string
	for _, t := range strings.Split(topicsEnv, ",") {
		if trimmed := strings.TrimSpace(t); trimmed != "" {
			topics = append(topics, trimmed)
		}
	}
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
		kgo.ConsumeTopics(topics...),
		kgo.DisableAutoCommit(),
	)
	if err != nil {
		log.Fatalf("create Kafka consumer: %v", err)
	}
	defer client.Close()

	log.Printf("storage writer started (brokers=%s topics=%v group=%s)", brokersEnv, topics, group)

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

		// Use a bounded shutdown context if ctx was canceled so in-flight batches drain cleanly.
		writeCtx := ctx
		var shutdownCancel context.CancelFunc
		if ctx.Err() != nil {
			writeCtx, shutdownCancel = context.WithTimeout(context.Background(), 10*time.Second)
		}

		var inserted int
		var writeErr error
		backoff := 250 * time.Millisecond
		for attempt := 0; attempt < 5; attempt++ {
			inserted, writeErr = bw.WriteEnvelopes(writeCtx, envs)
			if writeErr == nil {
				break
			}
			log.Printf("ClickHouse write attempt %d failed (offsets not committed): %v", attempt+1, writeErr)
			select {
			case <-writeCtx.Done():
				break
			case <-time.After(backoff):
				if backoff < 2*time.Second {
					backoff *= 2
				}
			}
			if writeCtx.Err() != nil {
				break
			}
		}
		if writeErr != nil {
			if shutdownCancel != nil {
				shutdownCancel()
			}
			log.Printf("ClickHouse write failed after retries (exiting without committing offsets): %v", writeErr)
			return
		}

		if err := client.CommitUncommittedOffsets(writeCtx); err != nil {
			if shutdownCancel != nil {
				shutdownCancel()
			}
			log.Printf("commit Kafka offsets failed: %v", err)
			continue
		}
		if shutdownCancel != nil {
			shutdownCancel()
		}
		log.Printf("flushed %d records from %d envelopes to ClickHouse", inserted, len(envs))
	}
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}
