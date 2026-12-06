import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorPanel } from '../primitives/ErrorPanel';
import { FreshnessBadge } from '../primitives/FreshnessBadge';

describe('ErrorPanel truth primitive', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('renders plain-language copy for network, permission, not_found, and server causes without raw HTTP status strings', () => {
    const cases = [
      {
        error: { message: 'Failed to fetch', status: 0, requestId: 'req-net-01', causeClass: 'network' },
        expectedCause: 'network',
        expectedTag: 'Network',
        expectedHeadline: 'Unable to reach the Hummingbird service',
      },
      {
        error: { message: 'HTTP 403: Forbidden', status: 403, requestId: 'req-perm-02', causeClass: 'permission' },
        expectedCause: 'permission',
        expectedTag: 'Permission',
        expectedHeadline: 'You do not have permission to view this data',
      },
      {
        error: { message: 'HTTP 404: Not Found', status: 404, requestId: 'req-nf-03', causeClass: 'not_found' },
        expectedCause: 'not_found',
        expectedTag: 'Not Found',
        expectedHeadline: 'This data source or resource could not be found',
      },
      {
        error: { message: 'HTTP 500: Internal Server Error', status: 500, requestId: 'req-srv-04', causeClass: 'server' },
        expectedCause: 'server',
        expectedTag: 'Server',
        expectedHeadline: 'The server encountered an unexpected problem',
      },
    ];

    for (const c of cases) {
      const { unmount } = render(<ErrorPanel error={c.error} context="Command Center" />);
      const alert = screen.getByRole('alert');
      expect(alert).toHaveAttribute('data-cause', c.expectedCause);
      expect(screen.getByText(c.expectedTag)).toBeInTheDocument();
      expect(screen.getByText(c.expectedHeadline)).toBeInTheDocument();
      expect(screen.getByText(`Request ID: ${c.error.requestId}`)).toBeInTheDocument();
      expect(alert.textContent).not.toContain('HTTP 404: Not Found');
      expect(alert.textContent).not.toContain('HTTP 500: Internal Server Error');
      unmount();
    }
  });

  it('invokes Retry callback and copies structured diagnostics JSON to clipboard', async () => {
    const onRetry = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });

    render(
      <ErrorPanel
        error={{
          message: 'HTTP 502: Bad Gateway',
          status: 502,
          requestId: 'req-diag-99',
          causeClass: 'server',
        }}
        context="Monitored Estate"
        onRetry={onRetry}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy diagnostics' }));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedJson = JSON.parse(writeText.mock.calls[0][0] as string) as Record<string, unknown>;
    expect(copiedJson.cause).toBe('server');
    expect(copiedJson.requestId).toBe('req-diag-99');
    expect(copiedJson.context).toBe('Monitored Estate');
    expect(copiedJson.detail).toBe('HTTP 502: Bad Gateway');
    expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument();
  });
});

describe('FreshnessBadge truth primitive', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders fresh neutral pill for recent updates (Updated 5s ago)', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-06T12:00:00Z').getTime();
    vi.setSystemTime(now);

    const { container } = render(<FreshnessBadge updatedAt={now - 5_000} />);
    expect(screen.getByText('Updated 5s ago')).toBeInTheDocument();
    const pill = container.querySelector('[data-tone]');
    expect(pill).toHaveAttribute('data-tone', 'neutral');
  });

  it('renders amber warn pill when data exceeds staleAfterMs (Updated 2m ago)', () => {
    vi.useFakeTimers();
    const now = new Date('2026-12-06T12:02:00Z').getTime();
    vi.setSystemTime(now);

    const { container } = render(<FreshnessBadge updatedAt={now - 120_000} staleAfterMs={30_000} />);
    expect(screen.getByText('Updated 2m ago')).toBeInTheDocument();
    const pill = container.querySelector('[data-tone]');
    expect(pill).toHaveAttribute('data-tone', 'warn');
  });

  it('renders Unavailable (crit) and never green Live when hasError is true', () => {
    const { container } = render(
      <FreshnessBadge updatedAt={Date.now()} streamConnected={true} hasError={true} />,
    );
    expect(screen.getByText('Unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Live')).not.toBeInTheDocument();
    const pill = container.querySelector('[data-tone]');
    expect(pill).toHaveAttribute('data-tone', 'crit');
  });

  it('renders green Live pill only when streamConnected is true and hasError is false', () => {
    const { container } = render(
      <FreshnessBadge updatedAt={Date.now()} streamConnected={true} hasError={false} />,
    );
    expect(screen.getByText('Live')).toBeInTheDocument();
    const pill = container.querySelector('[data-tone]');
    expect(pill).toHaveAttribute('data-tone', 'ok');
  });
});
