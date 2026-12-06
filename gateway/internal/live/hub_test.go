package live

import (
	"bufio"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"google.golang.org/protobuf/types/known/timestamppb"
)

type stubSink struct {
	published int
}

func (s *stubSink) Publish(_ context.Context, _ *ingestv1.Envelope) error {
	s.published++
	return nil
}

func (s *stubSink) Close() error { return nil }

func TestTapSinkStreamsTenantScopedSamplesOverSSE(t *testing.T) {
	hub := NewHubWithInternalKey("internal-secret")
	mux := http.NewServeMux()
	hub.RegisterHTTP(mux, nil)

	srv := httptest.NewServer(mux)
	defer srv.Close()

	// Unauthorized without internal key
	unauthResp, err := http.Get(srv.URL + "/v1/live/stream?tenant_id=t-1")
	if err != nil {
		t.Fatalf("unauth GET: %v", err)
	}
	_ = unauthResp.Body.Close()
	if unauthResp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 without internal key, got %d", unauthResp.StatusCode)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	req, err := http.NewRequestWithContext(ctx, http.MethodGet, srv.URL+"/v1/live/stream?tenant_id=t-1&metric_name=system.cpu.utilization", nil)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("X-Internal-Live-Key", "internal-secret")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("stream GET: %v", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("expected 200 OK, got %d", resp.StatusCode)
	}

	reader := bufio.NewReader(resp.Body)
	line, err := reader.ReadString('\n')
	if err != nil || !strings.HasPrefix(line, ": connected") {
		t.Fatalf("expected connected comment, got %q (err=%v)", line, err)
	}
	_, _ = reader.ReadString('\n')

	inner := &stubSink{}
	tapped := NewTapSink(inner, hub)

	// Other tenant should be filtered out
	_ = tapped.Publish(context.Background(), &ingestv1.Envelope{
		TenantId: "t-other",
		HostId:   "h-1",
		Payload: &ingestv1.Envelope_Metrics{
			Metrics: &ingestv1.MetricBatch{
				Samples: []*ingestv1.MetricSample{{
					MetricName: "system.cpu.utilization",
					Unit:       "percent",
					Value:      99.0,
					Timestamp:  timestamppb.New(time.Unix(1_700_000_000, 0)),
				}},
			},
		},
	})

	// Matching tenant + metric
	_ = tapped.Publish(context.Background(), &ingestv1.Envelope{
		TenantId: "t-1",
		HostId:   "h-1",
		Payload: &ingestv1.Envelope_Metrics{
			Metrics: &ingestv1.MetricBatch{
				Samples: []*ingestv1.MetricSample{{
					MetricName: "system.cpu.utilization",
					Unit:       "percent",
					Value:      42.5,
					Timestamp:  timestamppb.New(time.Unix(1_700_000_005, 0)),
				}},
			},
		},
	})

	var dataLine string
	for i := 0; i < 6; i++ {
		l, readErr := reader.ReadString('\n')
		if readErr != nil {
			t.Fatalf("read SSE line: %v", readErr)
		}
		if strings.HasPrefix(l, "data: ") {
			dataLine = strings.TrimPrefix(l, "data: ")
			break
		}
	}

	var evt SampleEvent
	if err := json.Unmarshal([]byte(dataLine), &evt); err != nil {
		t.Fatalf("unmarshal sample JSON %q: %v", dataLine, err)
	}
	if evt.HostID != "h-1" || evt.MetricName != "system.cpu.utilization" || evt.Value != 42.5 {
		t.Fatalf("unexpected sample event: %+v", evt)
	}
	if inner.published != 2 {
		t.Fatalf("expected inner sink called 2 times, got %d", inner.published)
	}
}

func TestLiveStreamFailsClosedWithoutAuthWhenInternalKeyEmpty(t *testing.T) {
	hub := NewHubWithInternalKey("")
	mux := http.NewServeMux()
	hub.RegisterHTTP(mux, nil)

	srv := httptest.NewServer(mux)
	defer srv.Close()

	resp, err := http.Get(srv.URL + "/v1/live/stream?tenant_id=11111111-1111-1111-1111-111111111111")
	if err != nil {
		t.Fatalf("GET: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 when internalKey empty and dualAuth nil, got %d", resp.StatusCode)
	}
}

func TestLiveStreamRejectsWrongInternalKey(t *testing.T) {
	hub := NewHubWithInternalKey("correct-secret")
	mux := http.NewServeMux()
	hub.RegisterHTTP(mux, nil)

	srv := httptest.NewServer(mux)
	defer srv.Close()

	req, _ := http.NewRequest(http.MethodGet, srv.URL+"/v1/live/stream?tenant_id=11111111-1111-1111-1111-111111111111", nil)
	req.Header.Set("X-Internal-Live-Key", "wrong-secret")
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("Do: %v", err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for wrong X-Internal-Live-Key, got %d", resp.StatusCode)
	}
}
