package live

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/abhimanyu840/HummingBird/gateway/internal/auth"
	"github.com/abhimanyu840/HummingBird/gateway/internal/sink"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
)

const (
	defaultSubscriberBuffer = 64
	keepaliveInterval       = 15 * time.Second
)

// SampleEvent matches the JSON payload consumed by the UI MetricPoint SSE parser.
type SampleEvent struct {
	TenantID   string  `json:"-"`
	Timestamp  string  `json:"timestamp"`
	Value      float64 `json:"value"`
	HostID     string  `json:"host_id"`
	MetricName string  `json:"metric_name"`
	Unit       string  `json:"unit"`
}

type subscriber struct {
	tenantID   string
	hostID     string
	metricName string
	ch         chan SampleEvent
}

// Hub fans out live metric samples to SSE subscribers without blocking ingest.
type Hub struct {
	mu          sync.RWMutex
	subscribers map[*subscriber]struct{}
	internalKey string
}

// NewHub creates a live telemetry broadcast hub.
func NewHub() *Hub {
	return &Hub{
		subscribers: make(map[*subscriber]struct{}),
		internalKey: strings.TrimSpace(os.Getenv("HUMMINGBIRD_LIVE_INTERNAL_KEY")),
	}
}

// NewHubWithInternalKey creates a live hub with an explicit internal proxy key (for tests/config).
func NewHubWithInternalKey(internalKey string) *Hub {
	return &Hub{
		subscribers: make(map[*subscriber]struct{}),
		internalKey: strings.TrimSpace(internalKey),
	}
}

func (h *Hub) subscribe(tenantID, hostID, metricName string) *subscriber {
	sub := &subscriber{
		tenantID:   strings.TrimSpace(tenantID),
		hostID:     strings.TrimSpace(hostID),
		metricName: strings.TrimSpace(metricName),
		ch:         make(chan SampleEvent, defaultSubscriberBuffer),
	}
	h.mu.Lock()
	h.subscribers[sub] = struct{}{}
	h.mu.Unlock()
	return sub
}

func (h *Hub) unsubscribe(sub *subscriber) {
	h.mu.Lock()
	delete(h.subscribers, sub)
	h.mu.Unlock()
}

// PublishEnvelope extracts metric samples from env and broadcasts them non-blockingly.
func (h *Hub) PublishEnvelope(env *ingestv1.Envelope) {
	if h == nil || env == nil {
		return
	}
	mb := env.GetMetrics()
	if mb == nil || len(mb.GetSamples()) == 0 {
		return
	}

	h.mu.RLock()
	hasSubs := len(h.subscribers) > 0
	if !hasSubs {
		h.mu.RUnlock()
		return
	}
	subs := make([]*subscriber, 0, len(h.subscribers))
	for s := range h.subscribers {
		if s.tenantID != "" && s.tenantID != env.GetTenantId() {
			continue
		}
		if s.hostID != "" && s.hostID != env.GetHostId() {
			continue
		}
		subs = append(subs, s)
	}
	h.mu.RUnlock()

	if len(subs) == 0 {
		return
	}

	sentFallback := time.Now().UTC()
	if ts := env.GetSentAt(); ts != nil {
		sentFallback = ts.AsTime().UTC()
	}

	for _, sample := range mb.GetSamples() {
		ts := sentFallback
		if st := sample.GetTimestamp(); st != nil {
			ts = st.AsTime().UTC()
		}
		evt := SampleEvent{
			TenantID:   env.GetTenantId(),
			Timestamp:  ts.Format(time.RFC3339Nano),
			Value:      sample.GetValue(),
			HostID:     env.GetHostId(),
			MetricName: sample.GetMetricName(),
			Unit:       sample.GetUnit(),
		}
		for _, sub := range subs {
			if sub.metricName != "" && sub.metricName != evt.MetricName {
				continue
			}
			select {
			case sub.ch <- evt:
			default:
				// Drop when slow subscriber buffer is full so ingest never stalls.
			}
		}
	}
}

// RegisterHTTP mounts GET /v1/live/stream on mux.
func (h *Hub) RegisterHTTP(mux *http.ServeMux, dualAuth *auth.DualAuthenticator) {
	mux.HandleFunc("/v1/live/stream", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}

		q := r.URL.Query()
		tenantID := strings.TrimSpace(q.Get("tenant_id"))

		if h.internalKey != "" {
			provided := r.Header.Get("X-Internal-Live-Key")
			if provided != "" && subtle.ConstantTimeCompare([]byte(provided), []byte(h.internalKey)) == 1 {
				if tenantID == "" {
					http.Error(w, "tenant_id is required", http.StatusBadRequest)
					return
				}
			} else if dualAuth != nil {
				id, err := dualAuth.AuthenticateHTTP(r)
				if err != nil {
					if errors.Is(err, auth.ErrUnauthenticated) {
						http.Error(w, "unauthorized", http.StatusUnauthorized)
						return
					}
					http.Error(w, "auth backend unavailable", http.StatusServiceUnavailable)
					return
				}
				tenantID = id.TenantID
			} else {
				http.Error(w, "unauthorized", http.StatusUnauthorized)
				return
			}
		} else if dualAuth != nil && r.Header.Get("Authorization") != "" {
			id, err := dualAuth.AuthenticateHTTP(r)
			if err != nil {
				if errors.Is(err, auth.ErrUnauthenticated) {
					http.Error(w, "unauthorized", http.StatusUnauthorized)
					return
				}
				http.Error(w, "auth backend unavailable", http.StatusServiceUnavailable)
				return
			}
			tenantID = id.TenantID
		} else if dualAuth != nil && tenantID == "" {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}

		flusher, ok := w.(http.Flusher)
		if !ok {
			http.Error(w, "streaming unsupported", http.StatusInternalServerError)
			return
		}

		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")
		w.WriteHeader(http.StatusOK)
		_, _ = fmt.Fprint(w, ": connected\n\n")
		flusher.Flush()

		sub := h.subscribe(tenantID, q.Get("host_id"), q.Get("metric_name"))
		defer h.unsubscribe(sub)

		ticker := time.NewTicker(keepaliveInterval)
		defer ticker.Stop()

		for {
			select {
			case <-r.Context().Done():
				return
			case evt := <-sub.ch:
				data, err := json.Marshal(evt)
				if err != nil {
					continue
				}
				_, _ = fmt.Fprintf(w, "event: sample\nid: %s\ndata: %s\n\n", evt.Timestamp, data)
				flusher.Flush()
			case <-ticker.C:
				_, _ = fmt.Fprint(w, ": ping\n\n")
				flusher.Flush()
			}
		}
	})
}

// TapSink wraps an existing sink.Sink and forwards published envelopes to Hub.
type TapSink struct {
	inner sink.Sink
	hub   *Hub
}

// NewTapSink wraps inner so every published envelope is also broadcast to hub.
func NewTapSink(inner sink.Sink, hub *Hub) *TapSink {
	return &TapSink{inner: inner, hub: hub}
}

func (t *TapSink) Publish(ctx context.Context, env *ingestv1.Envelope) error {
	t.hub.PublishEnvelope(env)
	return t.inner.Publish(ctx, env)
}

func (t *TapSink) Close() error {
	return t.inner.Close()
}
