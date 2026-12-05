module github.com/abhimanyu840/HummingBird/gateway

go 1.26.0

replace (
	github.com/abhimanyu840/HummingBird/proto/gen/go => ../proto/gen/go
	github.com/abhimanyu840/HummingBird/storage => ../storage
)

require (
	github.com/abhimanyu840/HummingBird/proto/gen/go v0.0.0-00010101000000-000000000000
	github.com/google/uuid v1.6.0
	google.golang.org/grpc v1.85.0
)

require (
	golang.org/x/net v0.60.0 // indirect
	golang.org/x/sys v0.48.0 // indirect
	golang.org/x/text v0.42.0 // indirect
	google.golang.org/genproto/googleapis/rpc v0.0.0-20260817212433-ac3dfec99bb1 // indirect
	google.golang.org/protobuf v1.36.12 // indirect
)
