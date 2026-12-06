package restapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/abhimanyu840/HummingBird/collectors/internal/vault"
	"github.com/abhimanyu840/HummingBird/mapper"
	"github.com/tidwall/gjson"
)

const defaultSessionTTL = 10 * time.Minute

type cachedAuthToken struct {
	headerName  string
	headerValue string
	expiresAt   time.Time
}

// AuthManager resolves Vault secrets and handles session_login / oauth2 / basic / bearer tokens.
type AuthManager struct {
	creds  vault.CredentialProvider
	mu     sync.Mutex
	tokens map[string]cachedAuthToken
}

// NewAuthManager creates an AuthManager backed by a Vault CredentialProvider.
func NewAuthManager(creds vault.CredentialProvider) *AuthManager {
	return &AuthManager{
		creds:  creds,
		tokens: make(map[string]cachedAuthToken),
	}
}

func targetCacheKey(t Target) string {
	return t.TenantID + ":" + t.SiteID + ":" + t.TargetID
}

// Invalidate drops any cached session/oauth token for the target (e.g., on HTTP 401).
func (m *AuthManager) Invalidate(t Target) {
	m.mu.Lock()
	delete(m.tokens, targetCacheKey(t))
	m.mu.Unlock()
}

// Apply injects authentication headers onto req according to target.Profile.AuthConfig.
func (m *AuthManager) Apply(ctx context.Context, client *http.Client, req *http.Request, target Target) error {
	cfg := target.Profile.AuthConfig
	authType := strings.ToLower(strings.TrimSpace(cfg.Type))
	if authType == "" || authType == "none" {
		return nil
	}

	if m.creds == nil {
		return errors.New("credential provider is required for authenticated target")
	}
	secrets, err := m.creds.GetSecret(ctx, target.TenantID, target.SecretRef)
	if err != nil {
		return fmt.Errorf("fetch vault secret: %w", err)
	}

	switch authType {
	case "basic":
		user := secrets["username"]
		pass := secrets["password"]
		if user == "" || pass == "" {
			return errors.New("basic auth requires username and password in vault secret")
		}
		req.SetBasicAuth(user, pass)
		return nil

	case "bearer_static":
		tok := strings.TrimSpace(secrets["token"])
		if tok == "" {
			return errors.New("bearer_static auth requires token in vault secret")
		}
		hName, hPrefix := normalizeHeader(cfg)
		req.Header.Set(hName, hPrefix+tok)
		return nil

	case "session_login", "oauth2_client_credentials":
		key := targetCacheKey(target)
		m.mu.Lock()
		cached, ok := m.tokens[key]
		m.mu.Unlock()
		if ok && time.Now().Before(cached.expiresAt) {
			req.Header.Set(cached.headerName, cached.headerValue)
			return nil
		}

		tok, err := m.fetchDynamicToken(ctx, client, target, cfg, secrets)
		if err != nil {
			return redactSecretErr(err, secrets)
		}
		m.mu.Lock()
		m.tokens[key] = tok
		m.mu.Unlock()
		req.Header.Set(tok.headerName, tok.headerValue)
		return nil

	default:
		return fmt.Errorf("unsupported auth type %q", cfg.Type)
	}
}

func (m *AuthManager) fetchDynamicToken(
	ctx context.Context,
	client *http.Client,
	target Target,
	cfg mapper.AuthConfig,
	secrets map[string]string,
) (cachedAuthToken, error) {
	loginURL, err := resolveURL(target.BaseURL, cfg.LoginPath)
	if err != nil {
		return cachedAuthToken{}, fmt.Errorf("resolve login_path: %w", err)
	}
	if _, _, err := ValidateAndResolveURL(ctx, loginURL, target.ssrfPolicy()); err != nil {
		return cachedAuthToken{}, err
	}

	var req *http.Request
	if strings.EqualFold(cfg.Type, "oauth2_client_credentials") {
		form := url.Values{}
		form.Set("grant_type", "client_credentials")
		form.Set("client_id", secrets["client_id"])
		form.Set("client_secret", secrets["client_secret"])
		req, err = http.NewRequestWithContext(ctx, http.MethodPost, loginURL, strings.NewReader(form.Encode()))
		if err != nil {
			return cachedAuthToken{}, err
		}
		req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	} else {
		bodyMap := map[string]string{}
		if u := secrets["username"]; u != "" {
			bodyMap["userId"] = u
			bodyMap["username"] = u
		}
		if p := secrets["password"]; p != "" {
			bodyMap["password"] = p
		}
		rawPayload, _ := json.Marshal(bodyMap)
		req, err = http.NewRequestWithContext(ctx, http.MethodPost, loginURL, bytes.NewReader(rawPayload))
		if err != nil {
			return cachedAuthToken{}, err
		}
		req.Header.Set("Content-Type", "application/json")
		if u, p := secrets["username"], secrets["password"]; u != "" && p != "" {
			req.SetBasicAuth(u, p)
		}
	}

	resp, err := client.Do(req)
	if err != nil {
		return cachedAuthToken{}, fmt.Errorf("auth request failed: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	bodyBytes, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return cachedAuthToken{}, fmt.Errorf("read auth response: %w", err)
	}
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return cachedAuthToken{}, fmt.Errorf("auth login returned status %d", resp.StatusCode)
	}

	gjsonPath := strings.TrimSpace(cfg.TokenGJSONPath)
	if gjsonPath == "" {
		if strings.EqualFold(cfg.Type, "oauth2_client_credentials") {
			gjsonPath = "access_token"
		} else {
			gjsonPath = "token"
		}
	}

	var token string
	// Support header-based session tokens (e.g., Brocade FOS returns Authorization header on /rest/login).
	if hdrVal := strings.TrimSpace(resp.Header.Get(gjsonPath)); hdrVal != "" {
		token = hdrVal
	} else if res := gjson.GetBytes(bodyBytes, gjsonPath); res.Exists() {
		token = strings.TrimSpace(res.String())
	}
	if token == "" {
		return cachedAuthToken{}, fmt.Errorf("auth token not found at %q", gjsonPath)
	}

	ttl := defaultSessionTTL
	if exp := gjson.GetBytes(bodyBytes, "expires_in").Int(); exp > 10 {
		ttl = time.Duration(exp-5) * time.Second
	}

	hName, hPrefix := normalizeHeader(cfg)
	return cachedAuthToken{
		headerName:  hName,
		headerValue: hPrefix + token,
		expiresAt:   time.Now().Add(ttl),
	}, nil
}

func normalizeHeader(cfg mapper.AuthConfig) (string, string) {
	name := strings.TrimSpace(cfg.HeaderName)
	if name == "" {
		name = "Authorization"
	}
	prefix := cfg.HeaderPrefix
	if prefix == "" && strings.EqualFold(name, "Authorization") && !strings.EqualFold(cfg.TokenGJSONPath, "Authorization") {
		prefix = "Bearer "
	}
	return name, prefix
}

func redactSecretErr(err error, secrets map[string]string) error {
	if err == nil {
		return nil
	}
	msg := err.Error()
	for _, v := range secrets {
		if len(v) >= 4 {
			msg = strings.ReplaceAll(msg, v, "[REDACTED]")
		}
	}
	return errors.New(msg)
}

func resolveURL(baseURL, pathOrURL string) (string, error) {
	base, err := url.Parse(strings.TrimSpace(baseURL))
	if err != nil {
		return "", err
	}
	ref, err := url.Parse(strings.TrimSpace(pathOrURL))
	if err != nil {
		return "", err
	}
	return base.ResolveReference(ref).String(), nil
}
