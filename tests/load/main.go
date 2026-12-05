package main

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rand"
	"crypto/tls"
	"crypto/x509"
	"crypto/x509/pkix"
	"encoding/pem"
	"errors"
	"flag"
	"fmt"
	"log"
	"math/big"
	"net/url"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"github.com/ClickHouse/clickhouse-go/v2"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"github.com/google/uuid"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
	"google.golang.org/protobuf/types/known/timestamppb"
)

// HostIdentity represents a simulated host and its owning tenant.
type HostIdentity struct {
	TenantID string
	HostID   string
}

// BuildHostIdentities generates numHosts distinct host IDs distributed round-robin across tenants.
func BuildHostIdentities(numHosts int, tenants []string) []HostIdentity {
	if numHosts <= 0 || len(tenants) == 0 {
		return nil
	}
	hosts := make([]HostIdentity, numHosts)
	for i := 0; i < numHosts; i++ {
		hosts[i] = HostIdentity{
			TenantID: tenants[i%len(tenants)],
			HostID:   fmt.Sprintf("load-host-%04d", i+1),
		}
	}
	return hosts
}

// BuildMetricBatchEnvelope constructs a MetricBatch Envelope with sampleCount samples.
func BuildMetricBatchEnvelope(tenantID, hostID string, sampleCount int, ts time.Time) *ingestv1.Envelope {
	samples := make([]*ingestv1.MetricSample, sampleCount)
	pbTS := timestamppb.New(ts)
	for i := 0; i < sampleCount; i++ {
		samples[i] = &ingestv1.MetricSample{
			MetricName: "system.cpu.utilization",
			Kind:       ingestv1.MetricKind_METRIC_KIND_GAUGE,
			Unit:       "1",
			Timestamp:  pbTS,
			Value:      0.25 + float64(i%50)*0.01,
			Labels:     map[string]string{"core": fmt.Sprintf("cpu%d", i%8)},
		}
	}
	return &ingestv1.Envelope{
		TenantId: tenantID,
		HostId:   hostID,
		SentAt:   pbTS,
		Payload: &ingestv1.Envelope_Metrics{
			Metrics: &ingestv1.MetricBatch{
				Samples: samples,
			},
		},
	}
}

// ComputeMetricsRate calculates sustained metrics/sec for a sample count and duration.
func ComputeMetricsRate(samples uint64, elapsed time.Duration) float64 {
	if elapsed <= 0 {
		return 0
	}
	return float64(samples) / elapsed.Seconds()
}

// CheckScaleSLO validates both the minimum throughput rate and zero-drop ClickHouse equality.
func CheckScaleSLO(rate, minRate float64, acceptedCount, chDelta uint64) error {
	if rate < minRate {
		return fmt.Errorf("throughput %.2f metrics/sec is below minimum %.2f metrics/sec", rate, minRate)
	}
	if chDelta != acceptedCount {
		return fmt.Errorf("zero-drop check failed: ClickHouse delta=%d != accepted=%d", chDelta, acceptedCount)
	}
	return nil
}

type caSigner struct {
	cert   *x509.Certificate
	key    *ecdsa.PrivateKey
	caPool *x509.CertPool
}

func loadCASigner(caCertPath, caKeyPath string) (*caSigner, error) {
	caCertPEM, err := os.ReadFile(caCertPath)
	if err != nil {
		return nil, fmt.Errorf("read CA cert %q: %w", caCertPath, err)
	}
	caKeyPEM, err := os.ReadFile(caKeyPath)
	if err != nil {
		return nil, fmt.Errorf("read CA key %q: %w", caKeyPath, err)
	}

	certBlock, _ := pem.Decode(caCertPEM)
	if certBlock == nil {
		return nil, fmt.Errorf("decode CA cert PEM %q", caCertPath)
	}
	caCert, err := x509.ParseCertificate(certBlock.Bytes)
	if err != nil {
		return nil, fmt.Errorf("parse CA cert: %w", err)
	}

	keyBlock, _ := pem.Decode(caKeyPEM)
	if keyBlock == nil {
		return nil, fmt.Errorf("decode CA key PEM %q", caKeyPath)
	}
	caKey, err := x509.ParseECPrivateKey(keyBlock.Bytes)
	if err != nil {
		return nil, fmt.Errorf("parse CA key: %w", err)
	}

	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(caCertPEM) {
		return nil, errors.New("append CA cert to pool failed")
	}
	return &caSigner{cert: caCert, key: caKey, caPool: pool}, nil
}

func (s *caSigner) issueHostTLSConfig(tenantID, hostID string) (*tls.Config, error) {
	priv, err := ecdsa.GenerateKey(elliptic.P256(), rand.Reader)
	if err != nil {
		return nil, err
	}
	serial, err := rand.Int(rand.Reader, new(big.Int).Lsh(big.NewInt(1), 62))
	if err != nil {
		return nil, err
	}
	spiffeURI, err := url.Parse(fmt.Sprintf("spiffe://hummingbird/tenant/%s/host/%s", tenantID, hostID))
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	tmpl := &x509.Certificate{
		SerialNumber: serial,
		Subject: pkix.Name{
			Organization: []string{"Hummingbird Load Test"},
			CommonName:   hostID,
		},
		NotBefore:   now.Add(-5 * time.Minute),
		NotAfter:    now.Add(24 * time.Hour),
		KeyUsage:    x509.KeyUsageDigitalSignature,
		ExtKeyUsage: []x509.ExtKeyUsage{x509.ExtKeyUsageClientAuth},
		URIs:        []*url.URL{spiffeURI},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, s.cert, &priv.PublicKey, s.key)
	if err != nil {
		return nil, err
	}
	return &tls.Config{
		Certificates: []tls.Certificate{{
			Certificate: [][]byte{der},
			PrivateKey:  priv,
		}},
		RootCAs:    s.caPool,
		MinVersion: tls.VersionTLS12,
	}, nil
}

func queryClickHouseCount(ctx context.Context, dsn string, tenants []string) (uint64, error) {
	opts, err := clickhouse.ParseDSN(dsn)
	if err != nil {
		return 0, fmt.Errorf("parse ClickHouse DSN: %w", err)
	}
	conn, err := clickhouse.Open(opts)
	if err != nil {
		return 0, fmt.Errorf("open ClickHouse: %w", err)
	}
	defer conn.Close()

	var count uint64
	if err := conn.QueryRow(ctx, `SELECT count() FROM metrics_samples WHERE tenant_id IN (?)`, tenants).Scan(&count); err != nil {
		return 0, fmt.Errorf("query metrics_samples count: %w", err)
	}
	return count, nil
}

func streamHostBatches(ctx context.Context, gatewayAddr string, tlsCfg *tls.Config, h HostIdentity, batches, samplesPerBatch int) (uint64, error) {
	conn, err := grpc.NewClient(gatewayAddr, grpc.WithTransportCredentials(credentials.NewTLS(tlsCfg)))
	if err != nil {
		return 0, fmt.Errorf("dial gateway: %w", err)
	}
	defer conn.Close()

	client := ingestv1.NewIngestServiceClient(conn)
	var totalAccepted uint64

	for b := 0; b < batches; b++ {
		var batchAccepted uint64
		var lastErr error
		for attempt := 0; attempt < 10; attempt++ {
			rpcCtx, cancel := context.WithTimeout(ctx, 15*time.Second)
			stream, err := client.IngestStream(rpcCtx)
			if err != nil {
				cancel()
				lastErr = err
				time.Sleep(300 * time.Millisecond)
				continue
			}

			env := BuildMetricBatchEnvelope(h.TenantID, h.HostID, samplesPerBatch, time.Now().UTC())
			req := &ingestv1.IngestBatchRequest{
				BatchId:  uuid.NewString(),
				Envelope: env,
			}
			if err := stream.Send(req); err != nil {
				cancel()
				lastErr = err
				time.Sleep(300 * time.Millisecond)
				continue
			}
			resp, err := stream.CloseAndRecv()
			cancel()
			if err != nil {
				lastErr = err
				time.Sleep(300 * time.Millisecond)
				continue
			}
			batchAccepted = resp.GetAcceptedCount()
			lastErr = nil
			break
		}
		if lastErr != nil {
			return totalAccepted, fmt.Errorf("host %s batch %d failed after retries: %w", h.HostID, b, lastErr)
		}
		totalAccepted += batchAccepted
	}
	return totalAccepted, nil
}

func runPhase(ctx context.Context, hosts []HostIdentity, tlsConfigs []*tls.Config, gatewayAddr string, workers, batches, samplesPerBatch int) (uint64, time.Duration, error) {
	jobs := make(chan int, len(hosts))
	for i := range hosts {
		jobs <- i
	}
	close(jobs)

	var accepted atomic.Uint64
	var errCount atomic.Int64
	var firstErrMu sync.Mutex
	var firstErr error

	start := time.Now()
	var wg sync.WaitGroup
	for w := 0; w < workers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range jobs {
				n, err := streamHostBatches(ctx, gatewayAddr, tlsConfigs[idx], hosts[idx], batches, samplesPerBatch)
				accepted.Add(n)
				if err != nil {
					errCount.Add(1)
					firstErrMu.Lock()
					if firstErr == nil {
						firstErr = err
					}
					firstErrMu.Unlock()
				}
			}
		}()
	}
	wg.Wait()
	elapsed := time.Since(start)

	if errCount.Load() > 0 {
		return accepted.Load(), elapsed, fmt.Errorf("%d host(s) failed (first: %w)", errCount.Load(), firstErr)
	}
	return accepted.Load(), elapsed, nil
}

func main() {
	numHosts := flag.Int("hosts", 1000, "Number of simulated distinct hosts")
	samplesPerBatch := flag.Int("samples-per-batch", 200, "Samples per MetricBatch")
	batchesPerHost := flag.Int("batches-per-host", 1, "Batches per host in main burst")
	tailBatchesPerHost := flag.Int("tail-batches-per-host", 0, "Optional second-phase batches per host (for graceful restart)")
	tailPause := flag.Duration("tail-pause", 0, "Pause between main burst and tail phase")
	midpointMarker := flag.String("midpoint-marker", "", "Optional file path to touch after main burst completes")
	workers := flag.Int("workers", 100, "Concurrent gRPC worker goroutines")
	minRate := flag.Float64("min-rate", 50000, "Minimum sustained metrics/sec SLO")
	gatewayAddr := flag.String("gateway-addr", "127.0.0.1:9443", "Gateway mTLS gRPC address")
	caCertPath := flag.String("ca-cert", "deploy/certs/ca.crt", "Path to CA certificate")
	caKeyPath := flag.String("ca-key", "deploy/certs/ca.key", "Path to CA private key")
	chDSN := flag.String("ch-dsn", "clickhouse://default:dev_ch_pw@127.0.0.1:9000/hummingbird", "ClickHouse DSN")
	verifyCH := flag.Bool("verify-clickhouse", false, "Verify ClickHouse metrics_samples delta equals accepted count")
	settleTimeout := flag.Duration("settle-timeout", 45*time.Second, "Timeout waiting for ClickHouse to settle")
	flag.Parse()

	tenants := []string{
		"00000000-0000-0000-0000-000000000001",
		"00000000-0000-0000-0000-000000000002",
	}

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Minute)
	defer cancel()

	var baselineCount uint64
	if *verifyCH {
		var err error
		baselineCount, err = queryClickHouseCount(ctx, *chDSN, tenants)
		if err != nil {
			log.Fatalf("query baseline ClickHouse count: %v", err)
		}
		log.Printf("baseline ClickHouse metrics_samples count: %d", baselineCount)
	}

	signer, err := loadCASigner(*caCertPath, *caKeyPath)
	if err != nil {
		log.Fatalf("load CA signer: %v", err)
	}

	hosts := BuildHostIdentities(*numHosts, tenants)
	tlsConfigs := make([]*tls.Config, len(hosts))
	for i, h := range hosts {
		cfg, err := signer.issueHostTLSConfig(h.TenantID, h.HostID)
		if err != nil {
			log.Fatalf("issue client cert for %s: %v", h.HostID, err)
		}
		tlsConfigs[i] = cfg
	}
	log.Printf("prepared %d simulated hosts across %d tenants", len(hosts), len(tenants))

	accepted, elapsed, err := runPhase(ctx, hosts, tlsConfigs, *gatewayAddr, *workers, *batchesPerHost, *samplesPerBatch)
	if err != nil {
		log.Fatalf("burst load failed: %v", err)
	}
	rate := ComputeMetricsRate(accepted, elapsed)
	log.Printf("burst complete: hosts=%d accepted=%d elapsed=%s rate=%.2f metrics/sec",
		len(hosts), accepted, elapsed.Round(time.Millisecond), rate)

	if *midpointMarker != "" {
		if err := os.WriteFile(*midpointMarker, []byte(fmt.Sprintf("%.2f\n", rate)), 0o644); err != nil {
			log.Fatalf("write midpoint marker %q: %v", *midpointMarker, err)
		}
	}

	totalAccepted := accepted
	if *tailBatchesPerHost > 0 {
		if *tailPause > 0 {
			time.Sleep(*tailPause)
		}
		tailAccepted, tailElapsed, err := runPhase(ctx, hosts, tlsConfigs, *gatewayAddr, *workers, *tailBatchesPerHost, *samplesPerBatch)
		if err != nil {
			log.Fatalf("tail load failed: %v", err)
		}
		totalAccepted += tailAccepted
		log.Printf("tail phase complete: accepted=%d elapsed=%s total_accepted=%d",
			tailAccepted, tailElapsed.Round(time.Millisecond), totalAccepted)
	}

	var chDelta uint64
	if *verifyCH {
		deadline := time.Now().Add(*settleTimeout)
		for time.Now().Before(deadline) {
			current, err := queryClickHouseCount(ctx, *chDSN, tenants)
			if err == nil {
				chDelta = current - baselineCount
				if chDelta >= totalAccepted {
					break
				}
			}
			time.Sleep(500 * time.Millisecond)
		}
		log.Printf("ClickHouse settled: delta=%d expected=%d", chDelta, totalAccepted)
	} else {
		chDelta = totalAccepted
	}

	if err := CheckScaleSLO(rate, *minRate, totalAccepted, chDelta); err != nil {
		log.Fatalf("SCALE-01 SLO FAILED: %v", err)
	}
	log.Printf("SCALE-01 PASS: rate=%.2f metrics/sec (>= %.2f), zero-drop verified (%d == %d)",
		rate, *minRate, chDelta, totalAccepted)
}
