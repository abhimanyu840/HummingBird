package vault

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"

	vaultapi "github.com/hashicorp/vault/api"
)

var (
	// ErrInvalidPath indicates a malformed or unsafe tenant/secret reference.
	ErrInvalidPath = errors.New("invalid vault tenant or secret reference")
	// ErrSecretNotFound indicates the requested secret does not exist.
	ErrSecretNotFound = errors.New("secret not found")
)

// CredentialProvider retrieves per-tenant credentials without exposing secret
// values in logs or errors.
type CredentialProvider interface {
	GetSecret(ctx context.Context, tenantID, secretRef string) (map[string]string, error)
}

// BuildTenantSecretPath validates tenantID and secretRef and constructs the
// canonical KV v2 path `tenants/<tenant_id>/<secret_ref>`.
func BuildTenantSecretPath(tenantID, secretRef string) (string, error) {
	t := strings.TrimSpace(tenantID)
	r := strings.TrimSpace(secretRef)
	if t == "" || r == "" {
		return "", ErrInvalidPath
	}
	if strings.Contains(t, "/") || strings.Contains(t, "\\") || strings.Contains(t, "..") {
		return "", ErrInvalidPath
	}
	if strings.Contains(r, "\\") || strings.HasPrefix(r, "/") || strings.HasSuffix(r, "/") {
		return "", ErrInvalidPath
	}
	for _, seg := range strings.Split(r, "/") {
		if seg == "" || seg == "." || seg == ".." {
			return "", ErrInvalidPath
		}
	}
	return fmt.Sprintf("tenants/%s/%s", t, r), nil
}

// VaultKV2Provider fetches per-tenant secrets from HashiCorp Vault KV v2.
type VaultKV2Provider struct {
	client *vaultapi.Client
	mount  string
}

// NewVaultKV2Provider creates a VaultKV2Provider from Vault address, token, and KV mount.
func NewVaultKV2Provider(addr, token, mount string) (*VaultKV2Provider, error) {
	cfg := vaultapi.DefaultConfig()
	if strings.TrimSpace(addr) != "" {
		cfg.Address = addr
	}
	client, err := vaultapi.NewClient(cfg)
	if err != nil {
		return nil, fmt.Errorf("init vault client: %w", err)
	}
	if strings.TrimSpace(token) != "" {
		client.SetToken(token)
	}
	return NewVaultKV2ProviderFromClient(client, mount)
}

// NewVaultKV2ProviderFromClient wraps an existing Vault API client.
func NewVaultKV2ProviderFromClient(client *vaultapi.Client, mount string) (*VaultKV2Provider, error) {
	if client == nil {
		return nil, errors.New("vault client is required")
	}
	m := strings.TrimSpace(mount)
	if m == "" {
		m = "secret"
	}
	return &VaultKV2Provider{
		client: client,
		mount:  m,
	}, nil
}

// String redacts sensitive provider state.
func (p *VaultKV2Provider) String() string {
	return fmt.Sprintf("VaultKV2Provider{mount:%q,token:[REDACTED]}", p.mount)
}

// GetSecret retrieves a secret from `tenants/<tenant_id>/<secret_ref>`.
func (p *VaultKV2Provider) GetSecret(ctx context.Context, tenantID, secretRef string) (map[string]string, error) {
	path, err := BuildTenantSecretPath(tenantID, secretRef)
	if err != nil {
		return nil, err
	}
	secret, err := p.client.KVv2(p.mount).Get(ctx, path)
	if err != nil {
		if errors.Is(err, vaultapi.ErrSecretNotFound) {
			return nil, fmt.Errorf("%w: %s", ErrSecretNotFound, path)
		}
		return nil, fmt.Errorf("vault kvv2 get %s: %w", path, err)
	}
	if secret == nil || secret.Data == nil {
		return nil, fmt.Errorf("%w: %s", ErrSecretNotFound, path)
	}

	out := make(map[string]string, len(secret.Data))
	for k, v := range secret.Data {
		if v == nil {
			continue
		}
		if s, ok := v.(string); ok {
			out[k] = s
		} else {
			out[k] = fmt.Sprint(v)
		}
	}
	return out, nil
}

// StaticDevProvider is an in-memory CredentialProvider for local dev and unit tests.
type StaticDevProvider struct {
	mu      sync.RWMutex
	secrets map[string]map[string]string
}

// NewStaticDevProvider initializes an in-memory secret store keyed by `tenants/<tenant_id>/<secret_ref>`.
func NewStaticDevProvider(initial map[string]map[string]string) *StaticDevProvider {
	copied := make(map[string]map[string]string, len(initial))
	for k, v := range initial {
		inner := make(map[string]string, len(v))
		for ik, iv := range v {
			inner[ik] = iv
		}
		copied[k] = inner
	}
	return &StaticDevProvider{secrets: copied}
}

// String redacts all stored secret values.
func (p *StaticDevProvider) String() string {
	return "StaticDevProvider{secrets:[REDACTED]}"
}

// Set stores a secret under `tenants/<tenant_id>/<secret_ref>`.
func (p *StaticDevProvider) Set(tenantID, secretRef string, data map[string]string) error {
	path, err := BuildTenantSecretPath(tenantID, secretRef)
	if err != nil {
		return err
	}
	inner := make(map[string]string, len(data))
	for k, v := range data {
		inner[k] = v
	}
	p.mu.Lock()
	p.secrets[path] = inner
	p.mu.Unlock()
	return nil
}

// GetSecret retrieves a defensive copy of the secret for `tenants/<tenant_id>/<secret_ref>`.
func (p *StaticDevProvider) GetSecret(_ context.Context, tenantID, secretRef string) (map[string]string, error) {
	path, err := BuildTenantSecretPath(tenantID, secretRef)
	if err != nil {
		return nil, err
	}
	p.mu.RLock()
	entry, ok := p.secrets[path]
	p.mu.RUnlock()
	if !ok {
		return nil, fmt.Errorf("%w: %s", ErrSecretNotFound, path)
	}
	out := make(map[string]string, len(entry))
	for k, v := range entry {
		out[k] = v
	}
	return out, nil
}
