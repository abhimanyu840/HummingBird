package ingest

import (
	"context"
	"io"

	"github.com/abhimanyu840/HummingBird/gateway/internal/auth"
	"github.com/abhimanyu840/HummingBird/gateway/internal/sink"
	ingestv1 "github.com/abhimanyu840/HummingBird/proto/gen/go/hummingbird/ingest/v1"
	"google.golang.org/grpc"
	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"
)

// MaxSamplesPerBatch bounds a single IngestBatchRequest to prevent memory exhaustion.
const MaxSamplesPerBatch = 10_000

// Server implements hummingbird.ingest.v1.IngestServiceServer.
type Server struct {
	ingestv1.UnimplementedIngestServiceServer
	sink sink.Sink
}

// NewServer creates an IngestServiceServer backed by the given Sink.
func NewServer(s sink.Sink) *Server {
	return &Server{sink: s}
}

func (s *Server) IngestBatch(ctx context.Context, req *ingestv1.IngestBatchRequest) (*ingestv1.IngestBatchResponse, error) {
	if req == nil {
		return nil, status.Error(codes.InvalidArgument, "request is required")
	}
	accepted, err := s.processRequest(ctx, req)
	if err != nil {
		return nil, err
	}
	return &ingestv1.IngestBatchResponse{
		BatchId:       req.GetBatchId(),
		AcceptedCount: accepted,
	}, nil
}

func (s *Server) IngestStream(stream grpc.ClientStreamingServer[ingestv1.IngestBatchRequest, ingestv1.IngestBatchResponse]) error {
	var totalAccepted uint64
	var lastBatchID string

	for {
		req, err := stream.Recv()
		if err == io.EOF {
			return stream.SendAndClose(&ingestv1.IngestBatchResponse{
				BatchId:       lastBatchID,
				AcceptedCount: totalAccepted,
			})
		}
		if err != nil {
			return err
		}
		lastBatchID = req.GetBatchId()
		accepted, err := s.processRequest(stream.Context(), req)
		if err != nil {
			return err
		}
		totalAccepted += accepted
	}
}

func (s *Server) processRequest(ctx context.Context, req *ingestv1.IngestBatchRequest) (uint64, error) {
	env := req.GetEnvelope()
	if _, _, err := auth.AuthorizeEnvelope(ctx, env); err != nil {
		return 0, err
	}

	var count uint64
	if mb := env.GetMetrics(); mb != nil {
		sampleLen := len(mb.GetSamples())
		if sampleLen > MaxSamplesPerBatch {
			return 0, status.Errorf(codes.ResourceExhausted, "batch sample count %d exceeds limit %d", sampleLen, MaxSamplesPerBatch)
		}
		count = uint64(sampleLen)
	} else {
		count = 1
	}

	if err := s.sink.Publish(ctx, env); err != nil {
		return 0, status.Errorf(codes.Internal, "publish envelope: %v", err)
	}
	return count, nil
}
