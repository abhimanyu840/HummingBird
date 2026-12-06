package jsoningest

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/abhimanyu840/HummingBird/gateway/internal/auth"
	"github.com/abhimanyu840/HummingBird/gateway/internal/sink"
	"github.com/abhimanyu840/HummingBird/mapper"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"google.golang.org/protobuf/types/known/timestamppb"
)

const (
	// DefaultMaxJSONBytes caps incoming JSON push payloads at 16 MiB.
	DefaultMaxJSONBytes int64 = 16 << 20
	ingestJSONPrefix          = "/api/v1/ingest/json"
)

// Handler handles generic and profile-mapped JSON metric pushes over HTTP.
type Handler struct {
	auth         *auth.DualAuthenticator
	sink         sink.Sink
	resolver     ProfileResolver
	maxBodyBytes int64
}

// NewHandler constructs a JSON ingest Handler.
func NewHandler(authenticator *auth.DualAuthenticator, s sink.Sink, resolver ProfileResolver) *Handler {
	return &Handler{
		auth:         authenticator,
		sink:         s,
		resolver:     resolver,
		maxBodyBytes: DefaultMaxJSONBytes,
	}
}

// RegisterHTTP mounts POST /api/v1/ingest/json and /api/v1/ingest/json/{profile_or_slug}.
func (h *Handler) RegisterHTTP(mux *http.ServeMux) {
	mux.Handle(ingestJSONPrefix, h)
	mux.Handle(ingestJSONPrefix+"/", h)
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	id, err := h.auth.AuthenticateHTTP(r)
	if err != nil {
		if errors.Is(err, auth.ErrUnauthenticated) {
			http.Error(w, "unauthorized", http.StatusUnauthorized)
			return
		}
		http.Error(w, "authentication error", http.StatusInternalServerError)
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
		return
	}

	maxBytes := h.maxBodyBytes
	if maxBytes <= 0 {
		maxBytes = DefaultMaxJSONBytes
	}
	r.Body = http.MaxBytesReader(w, r.Body, maxBytes)
	rawBody, err := io.ReadAll(r.Body)
	if err != nil {
		var maxErr *http.MaxBytesError
		if errors.As(err, &maxErr) {
			http.Error(w, "json payload exceeds limit", http.StatusRequestEntityTooLarge)
			return
		}
		http.Error(w, "read request body", http.StatusBadRequest)
		return
	}

	profileKey := strings.Trim(strings.TrimPrefix(r.URL.Path, ingestJSONPrefix), "/")
	if profileKey == "" {
		profileKey = strings.TrimSpace(r.URL.Query().Get("profile"))
	}

	defaultHost := strings.TrimSpace(id.HostID)
	if defaultHost == "" {
		defaultHost = mapper.DefaultHostID
	}
	now := time.Now().UTC()

	var (
		grouped  map[string][]*ingestv1.MetricSample
		warnings []string
	)
	if profileKey == "" {
		grouped, warnings, err = mapper.FlattenGenericJSON(rawBody, defaultHost, now)
		if err != nil {
			http.Error(w, "invalid json metrics payload: "+err.Error(), http.StatusBadRequest)
			return
		}
	} else {
		if h.resolver == nil {
			http.Error(w, "profile lookup unavailable", http.StatusNotFound)
			return
		}
		compiled, resErr := h.resolver.ResolveProfile(r.Context(), id.TenantID, profileKey)
		if resErr != nil {
			if errors.Is(resErr, ErrProfileNotFound) {
				http.Error(w, "mapping profile not found", http.StatusNotFound)
				return
			}
			http.Error(w, "resolve mapping profile: "+resErr.Error(), http.StatusInternalServerError)
			return
		}
		grouped, warnings, err = compiled.Evaluate(rawBody, defaultHost, now)
		if err != nil {
			http.Error(w, "evaluate mapping profile: "+err.Error(), http.StatusBadRequest)
			return
		}
	}

	hosts := make([]string, 0, len(grouped))
	for hostID := range grouped {
		hosts = append(hosts, hostID)
	}
	sort.Strings(hosts)

	sentAt := timestamppb.New(now)
	accepted := 0
	batches := 0
	for _, hostID := range hosts {
		samples := grouped[hostID]
		if len(samples) == 0 {
			continue
		}
		env := &ingestv1.Envelope{
			TenantId:      id.TenantID,
			HostId:        hostID,
			SchemaVersion: 1,
			SentAt:        sentAt,
			Payload: &ingestv1.Envelope_Metrics{
				Metrics: &ingestv1.MetricBatch{Samples: samples},
			},
		}
		if err := h.sink.Publish(r.Context(), env); err != nil {
			http.Error(w, "publish metrics: "+err.Error(), http.StatusInternalServerError)
			return
		}
		accepted += len(samples)
		batches++
	}

	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusAccepted)
	resp := map[string]any{
		"accepted": accepted,
		"batches":  batches,
	}
	if len(warnings) > 0 {
		resp["warnings"] = warnings
	}
	_ = json.NewEncoder(w).Encode(resp)
}
