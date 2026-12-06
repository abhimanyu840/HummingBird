package main

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/abhimanyu840/HummingBird/collectors/internal/cloud"
	"github.com/abhimanyu840/HummingBird/collectors/internal/k8s"
	"github.com/abhimanyu840/HummingBird/collectors/internal/ratelimit"
	"github.com/abhimanyu840/HummingBird/collectors/internal/restapi"
	"github.com/abhimanyu840/HummingBird/collectors/internal/shard"
	"github.com/abhimanyu840/HummingBird/collectors/internal/snmp"
	"github.com/abhimanyu840/HummingBird/collectors/internal/ssh"
	"github.com/abhimanyu840/HummingBird/collectors/internal/vault"
	"github.com/abhimanyu840/HummingBird/collectors/internal/winrm"
	"github.com/abhimanyu840/HummingBird/mapper"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/credentials"
)

// TargetSpec defines a configured agentless polling target.
type TargetSpec struct {
	Protocol     string          `json:"protocol"` // snmp, winrm, ssh, k8s, cloud, restapi, redfish
	TenantID     string          `json:"tenant_id"`
	SiteID       string          `json:"site_id"`
	TargetID     string          `json:"target_id"`
	Host         string          `json:"host"`
	Port         int             `json:"port"`
	SecretRef    string          `json:"secret_ref"`
	Version      string          `json:"version,omitempty"`
	OIDs         []string        `json:"oids,omitempty"`
	Provider     string          `json:"provider,omitempty"`
	Region       string          `json:"region,omitempty"`
	APIServer    string          `json:"api_server,omitempty"`
	UseTLS       bool            `json:"use_tls,omitempty"`
	BaseURL      string          `json:"base_url,omitempty"`
	EndpointPath string          `json:"endpoint_path,omitempty"`
	AllowPrivate bool            `json:"allow_private,omitempty"`
	AllowHTTP    bool            `json:"allow_http,omitempty"`
	Profile      *mapper.Profile `json:"profile,omitempty"`
}

func main() {
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()

	gatewayAddr := envOrDefault("HUMMINGBIRD_GATEWAY_ADDR", "127.0.0.1:9443")
	caPath := envOrDefault("HUMMINGBIRD_TLS_CA", "deploy/certs/ca.crt")
	certPath := envOrDefault("HUMMINGBIRD_TLS_CERT", "deploy/certs/agent.crt")
	keyPath := envOrDefault("HUMMINGBIRD_TLS_KEY", "deploy/certs/agent.key")
	shardIndex := envIntOrDefault("SHARD_INDEX", 0)
	shardCount := envIntOrDefault("SHARD_COUNT", 1)
	pollInterval := time.Duration(envIntOrDefault("POLL_INTERVAL_SECONDS", 30)) * time.Second

	credsProvider, err := initCredentialProvider()
	if err != nil {
		log.Fatalf("init credential provider: %v", err)
	}

	grpcConn, err := dialGatewayMTLS(gatewayAddr, caPath, certPath, keyPath)
	if err != nil {
		log.Fatalf("dial gateway %s: %v", gatewayAddr, err)
	}
	defer func() {
		_ = grpcConn.Close()
	}()

	ingestClient := ingestv1.NewIngestServiceClient(grpcConn)
	limiter := ratelimit.NewTargetLimiter(2, 4, 1*time.Second, 30*time.Second)

	snmpCol := snmp.NewCollector(credsProvider, nil)
	winrmCol := winrm.NewCollector(credsProvider, nil)
	sshCol := ssh.NewCollector(credsProvider, nil)
	k8sCol := k8s.NewCollector(credsProvider, nil)
	cloudCol := cloud.NewCollector(credsProvider, nil)
	restCol := restapi.NewCollector(credsProvider)

	syncer := restapi.NewControlPlaneSyncer(
		os.Getenv("HUMMINGBIRD_API_URL"),
		os.Getenv("HUMMINGBIRD_API_TOKEN"),
		os.Getenv("HUMMINGBIRD_TENANT_ID"),
	)
	syncInterval := time.Duration(envIntOrDefault("TARGET_SYNC_INTERVAL_SECONDS", 60)) * time.Second

	loadOwned := func() []TargetSpec {
		targets := loadTargetsFromEnv()
		if synced, err := syncer.FetchTargets(ctx); err != nil {
			log.Printf("control plane target sync failed (using env fallback): %v", err)
		} else {
			for _, st := range synced {
				p := st.Profile
				targets = append(targets, TargetSpec{
					Protocol:     "restapi",
					TenantID:     st.TenantID,
					SiteID:       st.SiteID,
					TargetID:     st.TargetID,
					SecretRef:    st.SecretRef,
					BaseURL:      st.BaseURL,
					EndpointPath: st.EndpointPath,
					AllowPrivate: st.AllowPrivate,
					Profile:      &p,
				})
			}
		}
		var owned []TargetSpec
		for _, t := range targets {
			if shard.OwnsTarget(t.TenantID, t.SiteID, t.TargetID, shardIndex, shardCount) {
				owned = append(owned, t)
			}
		}
		return owned
	}

	owned := loadOwned()
	log.Printf("collectors started (shard=%d/%d, owned_targets=%d, interval=%s)", shardIndex, shardCount, len(owned), pollInterval)

	var wg sync.WaitGroup
	ticker := time.NewTicker(pollInterval)
	defer ticker.Stop()
	syncTicker := time.NewTicker(syncInterval)
	defer syncTicker.Stop()

	runPoll := func() {
		for _, t := range owned {
			t := t
			wg.Add(1)
			go func() {
				defer wg.Done()
				key := fmt.Sprintf("%s:%s:%s", t.TenantID, t.SiteID, t.TargetID)
				if err := limiter.Wait(ctx, key); err != nil {
					return
				}
				envs, err := collectOne(ctx, t, snmpCol, winrmCol, sshCol, k8sCol, cloudCol, restCol)
				if err != nil {
					log.Printf("collect %s (%s) failed: %v", t.TargetID, t.Protocol, err)
					return
				}
				sendCtx, sendCancel := context.WithTimeout(ctx, 10*time.Second)
				defer sendCancel()
				for i, env := range envs {
					if env == nil {
						continue
					}
					_, err = ingestClient.IngestBatch(sendCtx, &ingestv1.IngestBatchRequest{
						Envelope: env,
						BatchId:  fmt.Sprintf("%s-%d-%d", t.TargetID, time.Now().UnixNano(), i),
					})
					if err != nil {
						log.Printf("ship %s failed: %v", t.TargetID, err)
					}
				}
			}()
		}
	}

	runPoll()
	for {
		select {
		case <-ctx.Done():
			log.Printf("collectors shutting down, draining in-flight polls")
			done := make(chan struct{})
			go func() {
				wg.Wait()
				close(done)
			}()
			select {
			case <-done:
			case <-time.After(10 * time.Second):
				log.Printf("collectors drain timeout exceeded")
			}
			return
		case <-syncTicker.C:
			owned = loadOwned()
		case <-ticker.C:
			runPoll()
		}
	}
}

func collectOne(
	ctx context.Context,
	t TargetSpec,
	snmpCol *snmp.Collector,
	winrmCol *winrm.Collector,
	sshCol *ssh.Collector,
	k8sCol *k8s.Collector,
	cloudCol *cloud.Collector,
	restCol *restapi.Collector,
) ([]*ingestv1.Envelope, error) {
	switch strings.ToLower(strings.TrimSpace(t.Protocol)) {
	case "snmp":
		env, err := snmpCol.Collect(ctx, snmp.Target{
			TenantID:  t.TenantID,
			SiteID:    t.SiteID,
			TargetID:  t.TargetID,
			Host:      t.Host,
			Port:      uint16(t.Port),
			Version:   t.Version,
			SecretRef: t.SecretRef,
			OIDs:      t.OIDs,
		})
		return []*ingestv1.Envelope{env}, err
	case "winrm":
		env, err := winrmCol.Collect(ctx, winrm.Target{
			TenantID:  t.TenantID,
			SiteID:    t.SiteID,
			TargetID:  t.TargetID,
			Host:      t.Host,
			Port:      t.Port,
			UseTLS:    t.UseTLS,
			SecretRef: t.SecretRef,
		})
		return []*ingestv1.Envelope{env}, err
	case "ssh":
		env, err := sshCol.Collect(ctx, ssh.Target{
			TenantID:  t.TenantID,
			SiteID:    t.SiteID,
			TargetID:  t.TargetID,
			Host:      t.Host,
			Port:      t.Port,
			SecretRef: t.SecretRef,
		})
		return []*ingestv1.Envelope{env}, err
	case "k8s":
		env, err := k8sCol.Collect(ctx, k8s.Target{
			TenantID:  t.TenantID,
			SiteID:    t.SiteID,
			TargetID:  t.TargetID,
			APIServer: t.APIServer,
			SecretRef: t.SecretRef,
		})
		return []*ingestv1.Envelope{env}, err
	case "cloud":
		env, err := cloudCol.Collect(ctx, cloud.Target{
			TenantID:  t.TenantID,
			SiteID:    t.SiteID,
			TargetID:  t.TargetID,
			Provider:  t.Provider,
			Region:    t.Region,
			SecretRef: t.SecretRef,
		})
		return []*ingestv1.Envelope{env}, err
	case "restapi", "redfish":
		if t.Profile == nil {
			return nil, fmt.Errorf("restapi target %s requires mapping profile", t.TargetID)
		}
		return restCol.Collect(ctx, restapi.Target{
			TenantID:     t.TenantID,
			SiteID:       t.SiteID,
			TargetID:     t.TargetID,
			BaseURL:      t.BaseURL,
			EndpointPath: t.EndpointPath,
			SecretRef:    t.SecretRef,
			AllowPrivate: t.AllowPrivate,
			AllowHTTP:    t.AllowHTTP,
			Profile:      *t.Profile,
		})
	default:
		return nil, fmt.Errorf("unknown protocol %q", t.Protocol)
	}
}

func initCredentialProvider() (vault.CredentialProvider, error) {
	if addr := strings.TrimSpace(os.Getenv("VAULT_ADDR")); addr != "" {
		token := os.Getenv("VAULT_TOKEN")
		mount := envOrDefault("VAULT_KV_MOUNT", "secret")
		return vault.NewVaultKV2Provider(addr, token, mount)
	}
	return vault.NewStaticDevProvider(nil), nil
}

func dialGatewayMTLS(addr, caPath, certPath, keyPath string) (*grpc.ClientConn, error) {
	caPEM, err := os.ReadFile(caPath)
	if err != nil {
		return nil, fmt.Errorf("read CA %q: %w", caPath, err)
	}
	pool := x509.NewCertPool()
	if !pool.AppendCertsFromPEM(caPEM) {
		return nil, fmt.Errorf("parse CA %q", caPath)
	}
	cert, err := tls.LoadX509KeyPair(certPath, keyPath)
	if err != nil {
		return nil, fmt.Errorf("load client keypair: %w", err)
	}
	tlsCfg := &tls.Config{
		Certificates: []tls.Certificate{cert},
		RootCAs:      pool,
		MinVersion:   tls.VersionTLS12,
	}
	return grpc.NewClient(addr, grpc.WithTransportCredentials(credentials.NewTLS(tlsCfg)))
}

func loadTargetsFromEnv() []TargetSpec {
	raw := strings.TrimSpace(os.Getenv("COLLECTOR_TARGETS_JSON"))
	if raw == "" {
		return nil
	}
	var specs []TargetSpec
	if err := json.Unmarshal([]byte(raw), &specs); err != nil {
		log.Printf("invalid COLLECTOR_TARGETS_JSON: %v", err)
		return nil
	}
	return specs
}

func envOrDefault(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func envIntOrDefault(key string, fallback int) int {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return fallback
	}
	return n
}
