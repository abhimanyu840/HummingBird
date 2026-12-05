package auth

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/tls"
	"crypto/x509"
	"encoding/hex"
	"errors"
	"math/big"
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync/atomic"
	"testing"
	"time"

	"github.com/google/uuid"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/credentials"
	"google.golang.org/grpc/metadata"
	"google.golang.org/grpc/peer"
	"google.golang.org/grpc/status"
)

type mockTokenVerifier struct {
	tokens map[string]struct {
		tenantID  string
		expiresAt time.Time
	}
	err   error
	calls atomic.Int32
}

func (m *mockTokenVerifier) VerifyToken(_ context.Context, tokenHash string) (string, time.Time, bool, error) {
	m.calls.Add(1)
	if m.err != nil {
		return "", time.Time{}, false, m.err
	}
	entry, ok := m.tokens[tokenHash]
	if !ok {
		return "", time.Time{}, false, nil
	}
	return entry.tenantID, entry.expiresAt, true, nil
}

func sha256Hex(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func makeTestCertWithSAN(t *testing.T, sanURI string) *x509.Certificate {
	t.Helper()
	priv, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("generate rsa key: %v", err)
	}
	u, err := url.Parse(sanURI)
	if err != nil {
		t.Fatalf("parse san uri: %v", err)
	}
	tmpl := &x509.Certificate{
		SerialNumber: big.NewInt(1),
		NotBefore:    time.Now().Add(-time.Hour),
		NotAfter:     time.Now().Add(time.Hour),
		URIs:         []*url.URL{u},
	}
	der, err := x509.CreateCertificate(rand.Reader, tmpl, tmpl, &priv.PublicKey, priv)
	if err != nil {
		t.Fatalf("create certificate: %v", err)
	}
	cert, err := x509.ParseCertificate(der)
	if err != nil {
		t.Fatalf("parse certificate: %v", err)
	}
	return cert
}

func TestDualAuthenticatorHTTP(t *testing.T) {
	tenantA := uuid.New().String()
	validToken := "hb_live_test_token_123"
	expiredToken := "hb_live_expired_token"

	verifier := &mockTokenVerifier{
		tokens: map[string]struct {
			tenantID  string
			expiresAt time.Time
		}{
			sha256Hex(validToken): {
				tenantID:  tenantA,
				expiresAt: time.Now().Add(time.Hour),
			},
			sha256Hex(expiredToken): {
				tenantID:  tenantA,
				expiresAt: time.Now().Add(-time.Minute),
			},
		},
	}

	auth := NewDualAuthenticator(verifier, WithCacheConfig(60*time.Second, 2))

	t.Run("accepts valid mTLS SPIFFE SAN without Bearer", func(t *testing.T) {
		cert := makeTestCertWithSAN(t, "spiffe://hummingbird/tenant/"+tenantA+"/host/web-01")
		req := httptest.NewRequest(http.MethodPost, "/v1/metrics", nil)
		req.TLS = &tls.ConnectionState{
			VerifiedChains: [][]*x509.Certificate{{cert}},
		}

		id, err := auth.AuthenticateHTTP(req)
		if err != nil {
			t.Fatalf("expected nil error, got %v", err)
		}
		if id.TenantID != tenantA || id.HostID != "web-01" || id.Method != "mtls" {
			t.Fatalf("unexpected identity: %+v", id)
		}
	})

	t.Run("accepts valid Bearer token and caches hit", func(t *testing.T) {
		before := verifier.calls.Load()
		req1 := httptest.NewRequest(http.MethodPost, "/v1/metrics", nil)
		req1.Header.Set("Authorization", "Bearer "+validToken)
		req1.Header.Set("X-Tenant-ID", uuid.New().String()) // must be ignored

		id1, err := auth.AuthenticateHTTP(req1)
		if err != nil {
			t.Fatalf("expected nil error, got %v", err)
		}
		if id1.TenantID != tenantA || id1.Method != "bearer" {
			t.Fatalf("unexpected identity: %+v", id1)
		}

		req2 := httptest.NewRequest(http.MethodPost, "/v1/metrics", nil)
		req2.Header.Set("Authorization", "Bearer "+validToken)
		id2, err := auth.AuthenticateHTTP(req2)
		if err != nil {
			t.Fatalf("expected nil error on cached call, got %v", err)
		}
		if id2.TenantID != tenantA {
			t.Fatalf("unexpected cached tenant: %s", id2.TenantID)
		}
		if got := verifier.calls.Load() - before; got != 1 {
			t.Fatalf("expected 1 verifier call due to cache hit, got %d", got)
		}
	})

	t.Run("rejects X-Tenant-ID only and missing/expired tokens", func(t *testing.T) {
		cases := []struct {
			name   string
			header string
		}{
			{name: "no auth header", header: ""},
			{name: "unknown token", header: "Bearer does-not-exist"},
			{name: "expired token", header: "Bearer " + expiredToken},
			{name: "non-bearer scheme", header: "Basic dXNlcjpwYXNz"},
		}
		for _, tc := range cases {
			t.Run(tc.name, func(t *testing.T) {
				req := httptest.NewRequest(http.MethodPost, "/v1/metrics", nil)
				req.Header.Set("X-Tenant-ID", tenantA)
				if tc.header != "" {
					req.Header.Set("Authorization", tc.header)
				}
				_, err := auth.AuthenticateHTTP(req)
				if !errors.Is(err, ErrUnauthenticated) {
					t.Fatalf("expected ErrUnauthenticated, got %v", err)
				}
			})
		}
	})

	t.Run("bounded cache evicts oldest when full", func(t *testing.T) {
		t1 := "tok-1"
		t2 := "tok-2"
		t3 := "tok-3"
		verifier.tokens[sha256Hex(t1)] = struct {
			tenantID  string
			expiresAt time.Time
		}{tenantID: tenantA, expiresAt: time.Now().Add(time.Hour)}
		verifier.tokens[sha256Hex(t2)] = struct {
			tenantID  string
			expiresAt time.Time
		}{tenantID: tenantA, expiresAt: time.Now().Add(time.Hour)}
		verifier.tokens[sha256Hex(t3)] = struct {
			tenantID  string
			expiresAt time.Time
		}{tenantID: tenantA, expiresAt: time.Now().Add(time.Hour)}

		boundedAuth := NewDualAuthenticator(verifier, WithCacheConfig(60*time.Second, 2))
		for _, tok := range []string{t1, t2, t3} {
			req := httptest.NewRequest(http.MethodPost, "/v1/metrics", nil)
			req.Header.Set("Authorization", "Bearer "+tok)
			if _, err := boundedAuth.AuthenticateHTTP(req); err != nil {
				t.Fatalf("auth failed for %s: %v", tok, err)
			}
		}
		if got := boundedAuth.cacheLen(); got != 2 {
			t.Fatalf("expected cache size capped at 2, got %d", got)
		}
	})
}

func TestDualAuthenticatorGRPC(t *testing.T) {
	tenantA := uuid.New().String()
	validToken := "hb_grpc_token"

	verifier := &mockTokenVerifier{
		tokens: map[string]struct {
			tenantID  string
			expiresAt time.Time
		}{
			sha256Hex(validToken): {
				tenantID:  tenantA,
				expiresAt: time.Now().Add(time.Hour),
			},
		},
	}
	auth := NewDualAuthenticator(verifier)

	t.Run("accepts mTLS peer in gRPC context", func(t *testing.T) {
		cert := makeTestCertWithSAN(t, "spiffe://hummingbird/tenant/"+tenantA+"/host/db-01")
		ctx := peer.NewContext(context.Background(), &peer.Peer{
			AuthInfo: credentials.TLSInfo{
				State: tls.ConnectionState{
					VerifiedChains: [][]*x509.Certificate{{cert}},
				},
			},
		})
		id, err := auth.AuthenticateGRPC(ctx)
		if err != nil {
			t.Fatalf("expected nil error, got %v", err)
		}
		if id.TenantID != tenantA || id.HostID != "db-01" || id.Method != "mtls" {
			t.Fatalf("unexpected identity: %+v", id)
		}
	})

	t.Run("accepts Bearer metadata in gRPC context", func(t *testing.T) {
		ctx := metadata.NewIncomingContext(context.Background(), metadata.Pairs(
			"authorization", "Bearer "+validToken,
			"x-tenant-id", uuid.New().String(),
		))
		id, err := auth.AuthenticateGRPC(ctx)
		if err != nil {
			t.Fatalf("expected nil error, got %v", err)
		}
		if id.TenantID != tenantA || id.Method != "bearer" {
			t.Fatalf("unexpected identity: %+v", id)
		}
	})

	t.Run("rejects unauthenticated gRPC context with Unauthenticated", func(t *testing.T) {
		ctx := metadata.NewIncomingContext(context.Background(), metadata.Pairs("x-tenant-id", tenantA))
		_, err := auth.AuthenticateGRPC(ctx)
		if status.Code(err) != codes.Unauthenticated {
			t.Fatalf("expected codes.Unauthenticated, got %v", err)
		}
	})
}
