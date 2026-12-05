package otlp

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/abhimanyu840/HummingBird/gateway/internal/auth"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"github.com/google/uuid"
	metricsv1 "go.opentelemetry.io/proto/otlp/collector/metrics/v1"
	logsv1 "go.opentelemetry.io/proto/otlp/collector/logs/v1"
	commonv1 "go.opentelemetry.io/proto/otlp/common/v1"
	otlp_logsv1 "go.opentelemetry.io/proto/otlp/logs/v1"
	otlp_metricsv1 "go.opentelemetry.io/proto/otlp/metrics/v1"
	resourcev1 "go.opentelemetry.io/proto/otlp/resource/v1"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/status"
	"google.golang.org/protobuf/encoding/protojson"
	"google.golang.org/protobuf/proto"
)

type stubVerifier struct {
	tokens map[string]string
}

func (s *stubVerifier) VerifyToken(_ context.Context, tokenHash string) (string, time.Time, bool, error) {
	tenantID, ok := s.tokens[tokenHash]
	if !ok {
		return "", time.Time{}, false, nil
	}
	return tenantID, time.Now().Add(time.Hour), true, nil
}

type recordingSink struct {
	mu        sync.Mutex
	envelopes []*ingestv1.Envelope
}

func (r *recordingSink) Publish(_ context.Context, env *ingestv1.Envelope) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.envelopes = append(r.envelopes, env)
	return nil
}

func (r *recordingSink) Close() error { return nil }

func sha256Hex(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func newTestOTLPServer(t *testing.T, tenantID, token string) (*Server, *recordingSink) {
	t.Helper()
	verifier := &stubVerifier{
		tokens: map[string]string{
			sha256Hex(token): tenantID,
		},
	}
	authenticator := auth.NewDualAuthenticator(verifier)
	rec := &recordingSink{}
	return NewServer(authenticator, rec), rec
}

func sampleMetricsRequest(spoofedTenant string) *metricsv1.ExportMetricsServiceRequest {
	return &metricsv1.ExportMetricsServiceRequest{
		ResourceMetrics: []*otlp_metricsv1.ResourceMetrics{
			{
				Resource: &resourcev1.Resource{
					Attributes: []*commonv1.KeyValue{
						{Key: "host.name", Value: &commonv1.AnyValue{Value: &commonv1.AnyValue_StringValue{StringValue: "app-node-01"}}},
						{Key: "tenant.id", Value: &commonv1.AnyValue{Value: &commonv1.AnyValue_StringValue{StringValue: spoofedTenant}}},
					},
				},
				ScopeMetrics: []*otlp_metricsv1.ScopeMetrics{
					{
						Metrics: []*otlp_metricsv1.Metric{
							{
								Name: "system.cpu.utilization",
								Unit: "1",
								Data: &otlp_metricsv1.Metric_Gauge{
									Gauge: &otlp_metricsv1.Gauge{
										DataPoints: []*otlp_metricsv1.NumberDataPoint{
											{
												TimeUnixNano: uint64(time.Now().UnixNano()),
												Value:        &otlp_metricsv1.NumberDataPoint_AsDouble{AsDouble: 0.72},
												Attributes: []*commonv1.KeyValue{
													{Key: "cpu", Value: &commonv1.AnyValue{Value: &commonv1.AnyValue_StringValue{StringValue: "cpu0"}}},
												},
											},
										},
									},
								},
							},
						},
					},
				},
			},
		},
	}
}

func sampleLogsRequest(spoofedTenant string) *logsv1.ExportLogsServiceRequest {
	return &logsv1.ExportLogsServiceRequest{
		ResourceLogs: []*otlp_logsv1.ResourceLogs{
			{
				Resource: &resourcev1.Resource{
					Attributes: []*commonv1.KeyValue{
						{Key: "service.name", Value: &commonv1.AnyValue{Value: &commonv1.AnyValue_StringValue{StringValue: "checkout-api"}}},
						{Key: "tenant.id", Value: &commonv1.AnyValue{Value: &commonv1.AnyValue_StringValue{StringValue: spoofedTenant}}},
					},
				},
				ScopeLogs: []*otlp_logsv1.ScopeLogs{
					{
						LogRecords: []*otlp_logsv1.LogRecord{
							{
								TimeUnixNano:   uint64(time.Now().UnixNano()),
								SeverityNumber: otlp_logsv1.SeverityNumber_SEVERITY_NUMBER_ERROR,
								Body:           &commonv1.AnyValue{Value: &commonv1.AnyValue_StringValue{StringValue: "database connection timeout"}},
							},
						},
					},
				},
			},
		},
	}
}

func TestOTLPHTTPMetricsAndLogs(t *testing.T) {
	realTenant := uuid.New().String()
	spoofedTenant := uuid.New().String()
	token := "otlp_secret_token"

	srv, rec := newTestOTLPServer(t, realTenant, token)
	mux := http.NewServeMux()
	srv.RegisterHTTP(mux)

	t.Run("POST /v1/metrics protobuf binds tenant_id from auth and ignores tenant.id attr", func(t *testing.T) {
		payload, err := proto.Marshal(sampleMetricsRequest(spoofedTenant))
		if err != nil {
			t.Fatalf("marshal otlp metrics: %v", err)
		}
		req := httptest.NewRequest(http.MethodPost, "/v1/metrics", bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/x-protobuf")
		req.Header.Set("Authorization", "Bearer "+token)
		req.Header.Set("X-Tenant-ID", spoofedTenant)

		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d: %s", w.Code, w.Body.String())
		}
		if len(rec.envelopes) != 1 {
			t.Fatalf("expected 1 envelope, got %d", len(rec.envelopes))
		}
		env := rec.envelopes[0]
		if env.GetTenantId() != realTenant {
			t.Fatalf("expected tenant_id %s, got %s", realTenant, env.GetTenantId())
		}
		if env.GetHostId() != "app-node-01" {
			t.Fatalf("expected host_id app-node-01, got %s", env.GetHostId())
		}
		samples := env.GetMetrics().GetSamples()
		if len(samples) != 1 || samples[0].GetMetricName() != "system.cpu.utilization" || samples[0].GetValue() != 0.72 {
			t.Fatalf("unexpected metric samples: %+v", samples)
		}
	})

	t.Run("POST /v1/logs JSON decodes and publishes Envelope_Logs", func(t *testing.T) {
		rec.envelopes = nil
		payload, err := protojson.Marshal(sampleLogsRequest(spoofedTenant))
		if err != nil {
			t.Fatalf("marshal otlp logs json: %v", err)
		}
		req := httptest.NewRequest(http.MethodPost, "/v1/logs", bytes.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Authorization", "Bearer "+token)

		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)

		if w.Code != http.StatusOK {
			t.Fatalf("expected 200 OK, got %d: %s", w.Code, w.Body.String())
		}
		if len(rec.envelopes) != 1 {
			t.Fatalf("expected 1 envelope, got %d", len(rec.envelopes))
		}
		env := rec.envelopes[0]
		if env.GetTenantId() != realTenant || env.GetHostId() != "checkout-api" {
			t.Fatalf("unexpected envelope identity: tenant=%s host=%s", env.GetTenantId(), env.GetHostId())
		}
		records := env.GetLogs().GetRecords()
		if len(records) != 1 || records[0].GetBody() != "database connection timeout" || records[0].GetSeverity() != ingestv1.LogSeverity_LOG_SEVERITY_ERROR {
			t.Fatalf("unexpected log records: %+v", records)
		}
	})

	t.Run("rejects unauthenticated request with 401", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodPost, "/v1/metrics", strings.NewReader("{}"))
		req.Header.Set("X-Tenant-ID", spoofedTenant)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if w.Code != http.StatusUnauthorized {
			t.Fatalf("expected 401, got %d", w.Code)
		}
	})

	t.Run("enforces 64 MiB MaxBytesReader limit with 413", func(t *testing.T) {
		srv.maxBodyBytes = 128
		defer func() { srv.maxBodyBytes = DefaultMaxBodyBytes }()

		oversized := bytes.Repeat([]byte("a"), 256)
		req := httptest.NewRequest(http.MethodPost, "/v1/metrics", bytes.NewReader(oversized))
		req.Header.Set("Content-Type", "application/x-protobuf")
		req.Header.Set("Authorization", "Bearer "+token)

		w := httptest.NewRecorder()
		mux.ServeHTTP(w, req)
		if w.Code != http.StatusRequestEntityTooLarge {
			t.Fatalf("expected 413, got %d", w.Code)
		}
	})
}

func TestOTLPGRPCExport(t *testing.T) {
	realTenant := uuid.New().String()
	spoofedTenant := uuid.New().String()
	token := "otlp_grpc_token"

	srv, rec := newTestOTLPServer(t, realTenant, token)

	t.Run("gRPC MetricsService Export publishes normalized Envelope", func(t *testing.T) {
		ctx := metadata.NewIncomingContext(context.Background(), metadata.Pairs("authorization", "Bearer "+token))
		_, err := srv.MetricsService().Export(ctx, sampleMetricsRequest(spoofedTenant))
		if err != nil {
			t.Fatalf("expected nil error, got %v", err)
		}
		if len(rec.envelopes) != 1 || rec.envelopes[0].GetTenantId() != realTenant {
			t.Fatalf("unexpected envelopes: %+v", rec.envelopes)
		}
	})

	t.Run("gRPC LogsService Export rejects unauthenticated context", func(t *testing.T) {
		_, err := srv.LogsService().Export(context.Background(), sampleLogsRequest(spoofedTenant))
		if status.Code(err) != codes.Unauthenticated {
			t.Fatalf("expected Unauthenticated, got %v", err)
		}
	})
}
