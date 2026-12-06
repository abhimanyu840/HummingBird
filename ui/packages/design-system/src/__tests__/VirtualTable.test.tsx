import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import { VirtualTable, type VirtualTableColumn } from '../index';

interface TestRow {
  id: string;
  name: string;
  cpu: number;
}

function makeRows(count: number): TestRow[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `host-${i + 1}`,
    name: `prod-core-${String(i + 1).padStart(5, '0')}`,
    cpu: (i * 7) % 100,
  }));
}

const COLUMNS: readonly VirtualTableColumn<TestRow>[] = [
  { key: 'name', header: 'Host', render: (row) => row.name },
  { key: 'cpu', header: 'CPU %', align: 'right', render: (row) => `${row.cpu}%` },
];

describe('VirtualTable', () => {
  it('renders 10,000 rows with O(viewport) DOM <tr> nodes and aria-rowcount="10000"', () => {
    const rows = makeRows(10_000);
    render(
      <VirtualTable
        label="Host inventory"
        rows={rows}
        columns={COLUMNS}
        rowHeight={44}
        height={520}
        overscan={6}
        getRowKey={(row) => row.id}
      />,
    );

    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('aria-rowcount', '10000');

    const tbody = grid.querySelector('tbody');
    expect(tbody).not.toBeNull();
    const trNodes = tbody!.querySelectorAll('tr');
    expect(trNodes.length).toBeLessThan(50);

    const dataRows = tbody!.querySelectorAll('tr[data-row-index]');
    expect(dataRows.length).toBeGreaterThan(0);
    expect(dataRows.length).toBeLessThan(30);
    expect(screen.getByText('prod-core-00001')).toBeInTheDocument();
    expect(screen.queryByText('prod-core-10000')).not.toBeInTheDocument();
  });

  it('sets 1-based aria-rowindex on visible rows and updates window on scroll', () => {
    const rows = makeRows(10_000);
    render(
      <VirtualTable
        label="Host inventory"
        rows={rows}
        columns={COLUMNS}
        rowHeight={44}
        height={440}
        overscan={2}
        getRowKey={(row) => row.id}
      />,
    );

    const region = screen.getByRole('region', { name: 'Host inventory' });
    const grid = within(region).getByRole('grid');
    const initialRows = grid.querySelectorAll('tbody tr[data-row-index]');
    expect(initialRows[0]).toHaveAttribute('aria-rowindex', '1');
    expect(initialRows[1]).toHaveAttribute('aria-rowindex', '2');

    fireEvent.scroll(region, { target: { scrollTop: 44 * 500 } });

    const scrolledRows = grid.querySelectorAll('tbody tr[data-row-index]');
    // startIndex = 500 - 2 = 498 -> 1-based aria-rowindex = 499
    expect(scrolledRows[0]).toHaveAttribute('aria-rowindex', '499');
    expect(screen.getByText('prod-core-00501')).toBeInTheDocument();
    expect(screen.queryByText('prod-core-00001')).not.toBeInTheDocument();
  });

  it('supports ArrowDown, PageDown, ArrowUp, PageUp, End, Home, and Enter keyboard navigation', () => {
    const rows = makeRows(200);
    const onRowActivate = vi.fn();
    render(
      <VirtualTable
        label="Host inventory"
        rows={rows}
        columns={COLUMNS}
        rowHeight={40}
        height={200}
        overscan={2}
        getRowKey={(row) => row.id}
        onRowActivate={onRowActivate}
      />,
    );

    const region = screen.getByRole('region', { name: 'Host inventory' });

    fireEvent.keyDown(region, { key: 'ArrowDown' });
    expect(region.querySelector('tr[data-active="true"]')).toHaveAttribute('data-row-index', '1');

    fireEvent.keyDown(region, { key: 'PageDown' });
    // pageSize = floor(200 / 40) = 5 -> 1 + 5 = 6
    expect(region.querySelector('tr[data-active="true"]')).toHaveAttribute('data-row-index', '6');

    fireEvent.keyDown(region, { key: 'ArrowUp' });
    expect(region.querySelector('tr[data-active="true"]')).toHaveAttribute('data-row-index', '5');

    fireEvent.keyDown(region, { key: 'PageUp' });
    expect(region.querySelector('tr[data-active="true"]')).toHaveAttribute('data-row-index', '0');

    fireEvent.keyDown(region, { key: 'End' });
    expect(region.querySelector('tr[data-active="true"]')).toHaveAttribute('data-row-index', '199');
    expect(screen.getByText('prod-core-00200')).toBeInTheDocument();

    fireEvent.keyDown(region, { key: 'Enter' });
    expect(onRowActivate).toHaveBeenCalledTimes(1);
    expect(onRowActivate).toHaveBeenCalledWith(rows[199], 199);

    fireEvent.keyDown(region, { key: 'Home' });
    expect(region.querySelector('tr[data-active="true"]')).toHaveAttribute('data-row-index', '0');
  });

  it('renders emptyMessage when rows is empty', () => {
    render(
      <VirtualTable
        label="Empty hosts"
        rows={[]}
        columns={COLUMNS}
        getRowKey={(row) => row.id}
        emptyMessage="No hosts matched your filter."
      />,
    );

    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('aria-rowcount', '0');
    expect(screen.getByText('No hosts matched your filter.')).toBeInTheDocument();
  });
});
