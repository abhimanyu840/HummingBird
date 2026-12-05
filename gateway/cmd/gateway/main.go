package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"log"
	"net"
	"os"
	"os/signal"
	"strings"
	"syscall"

	"github.com/abhimanyu840/HummingBird/gateway/internal/config"
	"github.com/abhimanyu840/HummingBird/gateway/internal/ingest"
	"github.com/abhimanyu840/HummingBird/gateway/internal/sink"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
)

func main() {
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	listenAddr := envOrDefault("HUMMINGBIRD_GATEWAY_LISTEN", "127.0.0.1:9443")
	caPath := envOrDefault("HUMMINGBIRD_TLS_CA", "deploy/certs/ca.crt")
	certPath := envOrDefault("HUMMINGBIRD_TLS_CERT", "deploy/certs/gateway.crt")
	keyPath := envOrDefault("HUMMINGBIRD_TLS_KEY", "deploy/certs/gateway.key")
	queueBackend := envOrDefault("QUEUE_BACKEND", "kafka")
	brokersEnv := envOrDefault("HUMMINGBIRD_KAFKA_BROKERS", "127.0.0.1:9092")
	kafkaTopic := envOrDefault("HUMMINGBIRD_KAFKA_TOPIC", "hummingbird.metrics.v1")
	chDSN := envOrDefault("HUMMINGBIRD_CH_DSN", "clickhouse://default:dev_ch_pw@127.0.0.1:9000/hummingbird")

	caPEM, err := os.ReadFile(caPath)
	if err != nil {
		log.Fatalf("read CA certificate %q: %v", caPath, err)
	}
	caPool := x509.NewCertPool()
	if !caPool.AppendCertsFromPEM(caPEM) {
		log.Fatalf("parse CA certificate %q: invalid PEM", caPath)
	}

	serverCert, err := tls.LoadX509KeyPair(certPath, keyPath)
	if err != nil {
		log.Fatalf("load gateway TLS keypair (%q, %q): %v", certPath, keyPath, err)
	}

	tlsCfg := &tls.Config{
		Certificates: []tls.Certificate{serverCert},
		ClientAuth:   tls.RequireAndVerifyClientCert,
		ClientCAs:    caPool,
		MinVersion:   tls.VersionTLS12,
	}

	s, err := sink.NewSink(ctx, sink.Config{
		QueueBackend:  queueBackend,
		KafkaBrokers:  strings.Split(brokersEnv, ","),
		KafkaTopic:    kafkaTopic,
		ClickHouseDSN: chDSN,
	})
	if err != nil {
		log.Fatalf("initialize sink (%s): %v", queueBackend, err)
	}
	defer func() {
		if err := s.Close(); err != nil {
			log.Printf("close sink error: %v", err)
		}
	}()

	lis, err := net.Listen("tcp", listenAddr)
	if err != nil {
		log.Fatalf("listen %s: %v", listenAddr, err)
	}

	grpcServer := grpc.NewServer(grpc.Creds(credentials.NewTLS(tlsCfg)))
	ingestv1.RegisterIngestServiceServer(grpcServer, ingest.NewServer(s))
	ingestv1.RegisterConfigServiceServer(grpcServer, config.NewServer(nil))

	go func() {
		<-ctx.Done()
		log.Printf("gateway shutting down")
		grpcServer.GracefulStop()
	}()

	log.Printf("gateway listening on %s (mTLS required, queue_backend=%s)", listenAddr, queueBackend)
	if err := grpcServer.Serve(lis); err != nil && !errors.Is(err, grpc.ErrServerStopped) {
		log.Fatalf("serve gRPC: %v", err)
	}
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}
