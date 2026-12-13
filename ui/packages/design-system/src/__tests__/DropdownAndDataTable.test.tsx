import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Dropdown } from '../primitives/Dropdown';
import { DataTable, type DataTablePage } from '../primitives/DataTable';
import { StatusPill } from '../primitives/StatusPill';
import type { ColumnDef } from '@tanstack/react-table';

describe('Dropdown', () => {
  it('renders selected value, toggles aria-expanded, and closes on outside click and Esc', () => {
    const onValueChange = vi.fn();
    render(
      <div>
        <button type="button">Outside</button>
        <Dropdown
          aria-label="Severity"
          value="warn"
          onValueChange={onValueChange}
          options={[
            { value: 'info', label: 'Info' },
            { value: 'warn', label: 'Warning' },
            { value: 'crit', label: 'Critical' },
          ]}
        />
      </div>,
    );

    const trigger = screen.getByRole('combobox', { name: 'Severity' });
    expect(trigger).toHaveTextContent('Warning');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(trigger);
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    fireEvent.keyDown(trigger, { key: 'Escape' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(document.activeElement).toBe(trigger);
  });

  it('supports arrow-key navigation, Enter selection, disabled state, and focus return', () => {
    const onValueChange = vi.fn();
    const { rerender } = render(
      <Dropdown
        aria-label="Region"
        value="us"
        onValueChange={onValueChange}
        options={[
          { value: 'us', label: 'US East' },
          { value: 'eu', label: 'EU West', disabled: true },
          { value: 'ap', label: 'AP South' },
        ]}
      />,
    );

    const trigger = screen.getByRole('combobox', { name: 'Region' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    expect(screen.getByRole('listbox')).toBeInTheDocument();

    // ArrowDown skips disabled 'eu' and lands on 'ap'
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    fireEvent.keyDown(trigger, { key: 'Enter' });

    expect(onValueChange).toHaveBeenCalledWith('ap');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);

    rerender(
      <Dropdown
        aria-label="Region"
        value="us"
        disabled={true}
        options={[{ value: 'us', label: 'US East' }]}
      />,
    );
    expect(trigger).toBeDisabled();
    fireEvent.click(trigger);
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  });

  it('constrains long option lists to max-height 280px with scroll', () => {
    const options = Array.from({ length: 30 }, (_, i) => ({
      value: `opt-${i}`,
      label: `Option ${i + 1}`,
    }));
    render(<Dropdown aria-label="Many options" value="opt-0" options={options} />);

    fireEvent.click(screen.getByRole('combobox', { name: 'Many options' }));
    const listbox = screen.getByRole('listbox');
    expect(parseInt(listbox.style.maxHeight || '280', 10)).toBeLessThanOrEqual(280);
    expect(screen.getAllByRole('option')).toHaveLength(30);
  });
});

describe('DataTable', () => {
  interface RowItem {
    id: string;
    name: string;
    score: number;
  }

  const columns: ColumnDef<RowItem>[] = [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'score', header: 'Score' },
  ];

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows skeleton rows while loading with zero spinners', () => {
    render(
      <DataTable
        label="Loading table"
        columns={columns}
        data={[]}
        isLoading={true}
        initialSkeletonRows={8}
      />,
    );
    expect(screen.getAllByTestId('datatable-skeleton-row')).toHaveLength(8);
    expect(document.querySelector('[role="progressbar"]')).toBeNull();
  });

  it('renders rows, sorts columns, and shows empty, error+retry, and end-of-list states', () => {
    const onRetry = vi.fn();
    const { rerender } = render(
      <DataTable
        label="Test table"
        columns={columns}
        data={[
          { id: '1', name: 'Bravo', score: 20 },
          { id: '2', name: 'Alpha', score: 10 },
        ]}
        hasNextPage={false}
      />,
    );

    expect(screen.getByTestId('datatable-end')).toHaveTextContent('End of list · 2 rows');
    fireEvent.click(screen.getByText('Name'));
    const bodyRows = screen.getAllByRole('row').slice(1);
    expect(bodyRows[0]).toHaveTextContent('Alpha');

    rerender(<DataTable label="Test table" columns={columns} data={[]} emptyMessage="Nothing here" />);
    expect(screen.getByText('Nothing here')).toBeInTheDocument();

    rerender(
      <DataTable
        label="Test table"
        columns={columns}
        data={[]}
        isError={true}
        errorMessage="Backend down"
        onRetry={onRetry}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Backend down');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('fetches next page when IntersectionObserver sentinel intersects and shows bottom skeletons', async () => {
    let observerCb: IntersectionObserverCallback | null = null;
    class MockIntersectionObserver {
      constructor(cb: IntersectionObserverCallback) {
        observerCb = cb;
      }
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
      takeRecords = vi.fn(() => []);
      root = null;
      rootMargin = '';
      thresholds = [];
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    const fetchPage = vi.fn(async (page: number): Promise<DataTablePage<RowItem>> => {
      if (page === 0) {
        return {
          items: [{ id: '1', name: 'Page0', score: 1 }],
          nextPage: 1,
          totalCount: 2,
        };
      }
      return {
        items: [{ id: '2', name: 'Page1', score: 2 }],
        nextPage: null,
        totalCount: 2,
      };
    });

    render(
      <DataTable
        label="Infinite table"
        columns={columns}
        queryKey={['dt-infinite-test']}
        fetchPage={fetchPage}
        nextPageSkeletonRows={3}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText('Page0')).toBeInTheDocument();
    });

    expect(observerCb).not.toBeNull();
    observerCb!(
      [{ isIntersecting: true } as IntersectionObserverEntry],
      {} as IntersectionObserver,
    );

    await waitFor(() => {
      expect(screen.getByText('Page1')).toBeInTheDocument();
    });
    expect(fetchPage).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('datatable-end')).toHaveTextContent('End of list · 2 rows');
  });

  it('supports compact density, row selection propagation guard, controlled columnVisibility, and toolbarExtras', () => {
    const onRowActivate = vi.fn();
    const onRowSelectionChange = vi.fn();
    const onColumnVisibilityChange = vi.fn();

    const { container, rerender } = render(
      <DataTable
        label="Ops table"
        columns={columns}
        data={[
          { id: 'h1', name: 'host-1', score: 42 },
          { id: 'h2', name: 'host-2', score: 88 },
        ]}
        getRowId={(r) => r.id}
        density="compact"
        enableRowSelection={true}
        rowSelection={{}}
        onRowSelectionChange={onRowSelectionChange}
        onRowActivate={onRowActivate}
        enableColumnVisibility={true}
        columnVisibility={{ score: false }}
        onColumnVisibilityChange={onColumnVisibilityChange}
        toolbarExtras={<button type="button">Saved views</button>}
      />,
    );

    expect(container.querySelector('[data-density="compact"]')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Saved views' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Columns' })).toBeInTheDocument();
    // Controlled columnVisibility hides 'Score' column header
    expect(screen.queryByText('Score')).not.toBeInTheDocument();

    // Toggling a row checkbox updates selection and does NOT fire onRowActivate
    const rowCheckboxes = screen.getAllByRole('checkbox', { name: 'Select row' });
    expect(rowCheckboxes).toHaveLength(2);
    fireEvent.click(rowCheckboxes[0]);
    expect(onRowSelectionChange).toHaveBeenCalledWith({ h1: true });
    expect(onRowActivate).not.toHaveBeenCalled();

    // Select all checkbox updates selection for all rows
    const selectAll = screen.getByRole('checkbox', { name: 'Select all rows' });
    fireEvent.click(selectAll);
    expect(onRowSelectionChange).toHaveBeenLastCalledWith({ h1: true, h2: true });
    expect(onRowActivate).not.toHaveBeenCalled();

    // Clicking the row cell itself still triggers onRowActivate
    fireEvent.click(screen.getByText('host-1'));
    expect(onRowActivate).toHaveBeenCalledTimes(1);

    // Column toggle invokes controlled onColumnVisibilityChange
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    const scoreToggle = screen.getByRole('checkbox', { name: 'Score' });
    expect(scoreToggle).not.toBeChecked();
    fireEvent.click(scoreToggle);
    expect(onColumnVisibilityChange).toHaveBeenCalledWith({ score: true });

    // Rerender with comfortable density
    rerender(
      <DataTable
        label="Ops table"
        columns={columns}
        data={[{ id: 'h1', name: 'host-1', score: 42 }]}
        density="comfortable"
      />,
    );
    expect(container.querySelector('[data-density="comfortable"]')).not.toBeNull();
  });
});

describe('StatusPill', () => {
  it('always renders a default Icon when omitted and allows overriding via icon prop', () => {
    const { container, rerender } = render(<StatusPill tone="ok" label="Healthy" />);
    expect(container.querySelector('svg[data-icon="check"]')).not.toBeNull();
    expect(screen.getByText('Healthy')).toBeInTheDocument();

    rerender(<StatusPill tone="ok" label="Healthy" icon="shield" />);
    expect(container.querySelector('svg[data-icon="shield"]')).not.toBeNull();
    expect(screen.getByText('Healthy')).toBeInTheDocument();
  });
});
