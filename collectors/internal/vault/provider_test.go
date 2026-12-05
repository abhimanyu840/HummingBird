package vault

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestBuildTenantSecretPath(t *testing.T) {
	t.Parallel()

	valid, err := BuildTenantSecretPath("tenant-a", "snmp/core-router")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if valid != "tenants/tenant-a/snmp/core-router" {
		t.Fatalf("got %q, want %q", valid, "tenants/tenant-a/snmp/core-router")
	}

	invalidCases := []struct {
		name      string
		tenantID  string
		secretRef string
	}{
		{"empty tenant", "", "snmp/router"},
		{"empty ref", "tenant-a", ""},
		{"traversal in ref", "tenant-a", "../tenant-b/snmp"},
		{"traversal in tenant", "../other", "snmp"},
		{"slash in tenant", "tenant-a/tenant-b", "snmp"},
		{"leading slash in ref", "tenant-a", "/snmp"},
		{"backslash in ref", "tenant-a", `snmp\router`},
	}

	for _, tc := range invalidCases {
		t.Run(tc.name, func(t *testing.T) {
			if _, err := BuildTenantSecretPath(tc.tenantID, tc.secretRef); !errors.Is(err, ErrInvalidPath) {
				t.Fatalf("expected ErrInvalidPath, got %v", err)
			}
		})
	}
}

func TestVaultKV2Provider_GetSecretAndRedaction(t *testing.T) {
	t.Parallel()

	const superSecret = "super-secret-auth-pass-999"
	var requestedPath string

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		requestedPath = r.URL.Path
		if r.URL.Path == "/v1/secret/data/tenants/tenant-a/snmp/edge1" {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]any{
				"data": map[string]any{
					"data": map[string]any{
						"username":  "snmpuser",
						"auth_pass": superSecret,
					},
					"metadata": map[string]any{
						"version": 1,
					},
				},
			})
			return
		}
		w.WriteHeader(http.StatusNotFound)
	}))
	defer srv.Close()

	provider, err := NewVaultKV2Provider(srv.URL, "dev-root-token", "secret")
	if err != nil {
		t.Fatalf("NewVaultKV2Provider: %v", err)
	}

	if strings.Contains(provider.String(), "dev-root-token") {
		t.Fatalf("provider.String() leaked token: %s", provider.String())
	}

	creds, err := provider.GetSecret(context.Background(), "tenant-a", "snmp/edge1")
	if err != nil {
		t.Fatalf("GetSecret: %v", err)
	}
	if requestedPath != "/v1/secret/data/tenants/tenant-a/snmp/edge1" {
		t.Fatalf("unexpected Vault path: %s", requestedPath)
	}
	if creds["username"] != "snmpuser" || creds["auth_pass"] != superSecret {
		t.Fatalf("unexpected creds map: %+v", creds)
	}

	// Missing secret must return ErrSecretNotFound without leaking values.
	_, err = provider.GetSecret(context.Background(), "tenant-a", "snmp/missing")
	if !errors.Is(err, ErrSecretNotFound) {
		t.Fatalf("expected ErrSecretNotFound, got %v", err)
	}
	if strings.Contains(err.Error(), superSecret) {
		t.Fatalf("error leaked secret value")
	}
}

func TestStaticDevProvider(t *testing.T) {
	t.Parallel()

	p := NewStaticDevProvider(nil)
	if err := p.Set("t1", "ssh/host1", map[string]string{"password": "pw-value"}); err != nil {
		t.Fatalf("Set: %v", err)
	}
	if strings.Contains(p.String(), "pw-value") {
		t.Fatalf("StaticDevProvider.String() leaked secret: %s", p.String())
	}

	got, err := p.GetSecret(context.Background(), "t1", "ssh/host1")
	if err != nil {
		t.Fatalf("GetSecret: %v", err)
	}
	if got["password"] != "pw-value" {
		t.Fatalf("got %q, want pw-value", got["password"])
	}
	if _, err := p.GetSecret(context.Background(), "t1", "../t2/ssh/host1"); !errors.Is(err, ErrInvalidPath) {
		t.Fatalf("expected ErrInvalidPath on traversal, got %v", err)
	}
}
