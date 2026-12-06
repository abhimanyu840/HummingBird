package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/abhimanyu840/HummingBird/gateway/internal/auth"
	"github.com/abhimanyu840/HummingBird/gateway/internal/config"
	"github.com/abhimanyu840/HummingBird/gateway/internal/ingest"
	"github.com/abhimanyu840/HummingBird/gateway/internal/jsoningest"
	"github.com/abhimanyu840/HummingBird/gateway/internal/live"
	"github.com/abhimanyu840/HummingBird/gateway/internal/otlp"
	"github.com/abhimanyu840/HummingBird/gateway/internal/promwrite"
	"github.com/abhimanyu840/HummingBird/gateway/internal/sink"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"github.com/jackc/pgx/v5/pgxpool"
	logsv1 "go.opentelemetry.io/proto/otlp/collector/logs/v1"
	metricsv1 "go.opentelemetry.io/proto/otlp/collector/metrics/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
)

func main() {
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	listenAddr := envOrDefault("HUMMINGBIRD_GATEWAY_LISTEN", "127.0.0.1:9443")
	otlpGRPCAddr := envOrDefault("HUMMINGBIRD_OTLP_GRPC_LISTEN", "127.0.0.1:4317")
	otlpHTTPAddr := envOrDefault("HUMMINGBIRD_OTLP_HTTP_LISTEN", "127.0.0.1:4318")
	otlpTLSEnabled := strings.EqualFold(envOrDefault("HUMMINGBIRD_OTLP_TLS_ENABLED", "false"), "true")

	caPath := envOrDefault("HUMMINGBIRD_TLS_CA", "deploy/certs/ca.crt")
	certPath := envOrDefault("HUMMINGBIRD_TLS_CERT", "deploy/certs/gateway.crt")
	keyPath := envOrDefault("HUMMINGBIRD_TLS_KEY", "deploy/certs/gateway.key")
	queueBackend := envOrDefault("QUEUE_BACKEND", "kafka")
	brokersEnv := envOrDefault("HUMMINGBIRD_KAFKA_BROKERS", "127.0.0.1:9092")
	kafkaTopic := envOrDefault("HUMMINGBIRD_KAFKA_TOPIC", "hummingbird.metrics.v1")
	chDSN := envOrDefault("HUMMINGBIRD_CH_DSN", "clickhouse://default:dev_ch_pw@127.0.0.1:9000/hummingbird")
	pgAppDSN := envOrDefault("HUMMINGBIRD_PG_APP_DSN", "postgresql://hummingbird_app:dev_app_pw@127.0.0.1:5432/hummingbird")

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

	var tokenVerifier auth.TokenVerifier
	var pgPool *pgxpool.Pool
	if pgAppDSN != "" {
		var err error
		pgPool, err = pgxpool.New(ctx, pgAppDSN)
		if err != nil {
			log.Fatalf("initialize postgres token pool: %v", err)
		}
		defer pgPool.Close()
		tokenVerifier = auth.NewPostgresTokenVerifier(pgPool)
	}
	dualAuth := auth.NewDualAuthenticator(tokenVerifier)
	var profileResolver jsoningest.ProfileResolver
	if pgPool != nil {
		profileResolver = jsoningest.NewPostgresProfileResolver(pgPool)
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

	liveHub := live.NewHub()
	if strings.TrimSpace(os.Getenv("HUMMINGBIRD_LIVE_INTERNAL_KEY")) == "" {
		log.Printf("live hub: HUMMINGBIRD_LIVE_INTERNAL_KEY unset; internal relay path disabled (direct auth required)")
	}
	tappedSink := live.NewTapSink(s, liveHub)

	// 1. Existing mTLS gRPC ingest/config server (:9443).
	lis, err := net.Listen("tcp", listenAddr)
	if err != nil {
		log.Fatalf("listen %s: %v", listenAddr, err)
	}
	grpcServer := grpc.NewServer(grpc.Creds(credentials.NewTLS(tlsCfg)))
	ingestv1.RegisterIngestServiceServer(grpcServer, ingest.NewServer(tappedSink))
	ingestv1.RegisterConfigServiceServer(grpcServer, config.NewServer(nil))

	// 2. OTLP gRPC server (:4317), optional TLS/mTLS or plaintext with Bearer auth.
	otlpLis, err := net.Listen("tcp", otlpGRPCAddr)
	if err != nil {
		log.Fatalf("listen OTLP gRPC %s: %v", otlpGRPCAddr, err)
	}
	var otlpTLSConfig *tls.Config
	var otlpGRPCOpts []grpc.ServerOption
	if otlpTLSEnabled {
		otlpTLSConfig = &tls.Config{
			Certificates: []tls.Certificate{serverCert},
			ClientAuth:   tls.VerifyClientCertIfGiven,
			ClientCAs:    caPool,
			MinVersion:   tls.VersionTLS12,
		}
		otlpGRPCOpts = append(otlpGRPCOpts, grpc.Creds(credentials.NewTLS(otlpTLSConfig)))
	}
	otlpGRPCServer := grpc.NewServer(otlpGRPCOpts...)
	otlpSrv := otlp.NewServer(dualAuth, tappedSink)
	metricsv1.RegisterMetricsServiceServer(otlpGRPCServer, otlpSrv.MetricsService())
	logsv1.RegisterLogsServiceServer(otlpGRPCServer, otlpSrv.LogsService())

	// 3. Combined OTLP HTTP + Prometheus remote-write + Live SSE HTTP server (:4318).
	httpMux := http.NewServeMux()
	otlpSrv.RegisterHTTP(httpMux)
	promHandler := promwrite.NewHandler(dualAuth, tappedSink)
	promHandler.RegisterHTTP(httpMux)
	jsonHandler := jsoningest.NewHandler(dualAuth, tappedSink, profileResolver)
	jsonHandler.RegisterHTTP(httpMux)
	liveHub.RegisterHTTP(httpMux, dualAuth)
	httpMux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(`{"status":"ok"}`))
	})

	httpServer := &http.Server{
		Addr:              otlpHTTPAddr,
		Handler:           httpMux,
		ReadHeaderTimeout: 10 * time.Second,
		TLSConfig:         otlpTLSConfig,
	}

	var wg sync.WaitGroup
	errCh := make(chan error, 3)

	wg.Add(1)
	go func() {
		defer wg.Done()
		log.Printf("gateway mTLS gRPC listening on %s (queue_backend=%s)", listenAddr, queueBackend)
		if err := grpcServer.Serve(lis); err != nil && !errors.Is(err, grpc.ErrServerStopped) {
			errCh <- err
		}
	}()

	wg.Add(1)
	go func() {
		defer wg.Done()
		log.Printf("gateway OTLP gRPC listening on %s (tls=%t)", otlpGRPCAddr, otlpTLSEnabled)
		if err := otlpGRPCServer.Serve(otlpLis); err != nil && !errors.Is(err, grpc.ErrServerStopped) {
			errCh <- err
		}
	}()

	wg.Add(1)
	go func() {
		defer wg.Done()
		log.Printf("gateway OTLP HTTP + Prometheus remote-write listening on %s (tls=%t)", otlpHTTPAddr, otlpTLSEnabled)
		var serveErr error
		if otlpTLSEnabled {
			serveErr = httpServer.ListenAndServeTLS("", "")
		} else {
			serveErr = httpServer.ListenAndServe()
		}
		if serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
			errCh <- serveErr
		}
	}()

	select {
	case <-ctx.Done():
		log.Printf("gateway shutting down")
	case serveErr := <-errCh:
		log.Printf("gateway server error, shutting down: %v", serveErr)
		cancel()
	}

	grpcServer.GracefulStop()
	otlpGRPCServer.GracefulStop()
	shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer shutdownCancel()
	if err := httpServer.Shutdown(shutdownCtx); err != nil {
		log.Printf("http server shutdown error: %v", err)
	}
	wg.Wait()
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}
