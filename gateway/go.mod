module github.com/abhimanyu840/HummingBird/gateway

go 1.26.0

replace (
	github.com/abhimanyu840/HummingBird/proto/gen/go => ../proto/gen/go
	github.com/abhimanyu840/HummingBird/storage => ../storage
)

require (
	github.com/abhimanyu840/HummingBird/proto/gen/go v0.0.0
	github.com/abhimanyu840/HummingBird/storage v0.0.0-00010101000000-000000000000
	github.com/google/uuid v1.6.0
	github.com/twmb/franz-go v1.22.4
	google.golang.org/grpc v1.85.0
	google.golang.org/protobuf v1.36.12
)

require (
	github.com/ClickHouse/ch-go v0.76.0 // indirect
	github.com/ClickHouse/clickhouse-go/v2 v2.52.0 // indirect
	github.com/andybalholm/brotli v1.3.0 // indirect
	github.com/cespare/xxhash/v2 v2.3.0 // indirect
	github.com/go-faster/city v1.0.1 // indirect
	github.com/go-faster/errors v0.8.0 // indirect
	github.com/klauspost/compress v1.20.5 // indirect
	github.com/paulmach/orb v0.14.0 // indirect
	github.com/pierrec/lz4/v4 v4.1.34 // indirect
	github.com/segmentio/asm v1.2.1 // indirect
	github.com/shopspring/decimal v1.6.0 // indirect
	github.com/twmb/franz-go/pkg/kmsg v1.15.2 // indirect
	go.opentelemetry.io/otel v1.47.0 // indirect
	go.opentelemetry.io/otel/trace v1.47.0 // indirect
	golang.org/x/net v0.63.0 // indirect
	golang.org/x/sys v0.50.0 // indirect
	golang.org/x/text v0.44.0 // indirect
	google.golang.org/genproto/googleapis/rpc v0.0.0-20261110000943-09e21b237f2c // indirect
)
