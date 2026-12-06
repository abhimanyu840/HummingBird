import { afterEach, describe, expect, it, vi } from 'vitest';
import * as metricsApi from './metricsApi';

describe('mfe-metrics PromQL v1 API client & expression builder', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('compiles Visual Builder options into a valid PromQL expression', () => {
    const buildPromqlExpression = (
      metricsApi as unknown as {
        buildPromqlExpression: (opts: {
          metric: string;
          aggregation: 'none' | 'avg' | 'sum' | 'min' | 'max';
          hostId?: string;
          byLabel?: string;
        }) => string;
      }
    ).buildPromqlExpression;

    expect(typeof buildPromqlExpression).toBe('function');
    expect(
      buildPromqlExpression({
        metric: 'system.cpu.utilization',
        aggregation: 'avg',
        hostId: 'prod-01',
        byLabel: 'host_id',
      }),
    ).toBe('avg by (host_id)(system.cpu.utilization{host_id="prod-01"})');

    expect(
      buildPromqlExpression({
        metric: 'system.memory.utilization',
        aggregation: 'none',
      }),
    ).toBe('system.memory.utilization');
  });

  it('calls /api/v1/query_range (not /api/v1/promql/query_range) and returns matrix series', async () => {
    const fetchPromqlQueryRange = (
      metricsApi as unknown as {
        fetchPromqlQueryRange: (
          params: { query: string; start: string; end: string; step: string },
          token: string,
          signal?: AbortSignal,
        ) => Promise<Array<{ metric: Record<string, string>; values: [number, string][] }>>;
      }
    ).fetchPromqlQueryRange;

    expect(typeof fetchPromqlQueryRange).toBe('function');

    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          status: 'success',
          data: {
            resultType: 'matrix',
            result: [
              {
                metric: { __name__: 'system.cpu.utilization', host_id: 'prod-01' },
                values: [
                  [1700000000, '42.5'],
                  [1700000060, '44.0'],
                ],
              },
            ],
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    vi.stubGlobal('fetch', mockFetch);

    const series = await fetchPromqlQueryRange(
      {
        query: 'avg by (host_id)(system.cpu.utilization{host_id="prod-01"})',
        start: '1700000000',
        end: '1700000900',
        step: '60s',
      },
      'test-token',
    );

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const requestedUrl = String((mockFetch.mock.calls[0] as unknown[])[0]);
    expect(requestedUrl).toContain('/api/v1/query_range?');
    expect(requestedUrl).not.toContain('/api/v1/promql/');
    expect(series).toHaveLength(1);
    expect(series[0].metric.host_id).toBe('prod-01');
    expect(series[0].values[1]).toEqual([1700000060, '44.0']);
  });
});
