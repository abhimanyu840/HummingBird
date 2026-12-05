import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';
import {
  CommandPalette,
  Drawer,
  HummingbirdLogo,
  Icon,
  KpiSparkCard,
  Modal,
  PopoverMenu,
  Sparkline,
  StatusPill,
  ToastRegion,
  type CommandItem,
  type ToastItem,
} from '../index';

describe('@hummingbird/design-system primitives', () => {
  it('Modal opens via showModal(), closes on button & Esc, and resets returnValue', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open={false} onClose={onClose} title="Connect Source">
        <p>Modal body</p>
      </Modal>,
    );

    const dialog = document.querySelector('dialog') as HTMLDialogElement;
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('closedby', 'any');
    expect(dialog).not.toHaveAttribute('open');

    rerender(
      <Modal open={true} onClose={onClose} title="Connect Source">
        <p>Modal body</p>
      </Modal>,
    );

    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('aria-modal', 'true');

    dialog.returnValue = 'stale-value';
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog.returnValue).toBe('');
    expect(dialog).not.toHaveAttribute('open');

    // Re-open (parent sets open=false on close, then open=true to reopen)
    rerender(
      <Modal open={false} onClose={onClose} title="Connect Source">
        <p>Modal body</p>
      </Modal>,
    );
    rerender(
      <Modal open={true} onClose={onClose} title="Connect Source">
        <p>Modal body</p>
      </Modal>,
    );
    expect(dialog).toHaveAttribute('open');
    dialog.returnValue = 'esc-close';
    dialog.close();
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(dialog.returnValue).toBe('');
  });

  it('Drawer supports blocking modal mode and non-blocking show() mode', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <Drawer open={true} onClose={onClose} title="Inspector" side="left" blocking={false}>
        <div>Inspector content</div>
      </Drawer>,
    );

    const dialog = document.querySelector('dialog') as HTMLDialogElement;
    expect(dialog).toHaveAttribute('open');
    expect(dialog).not.toHaveAttribute('aria-modal');
    expect(dialog).toHaveAttribute('data-side', 'left');

    rerender(
      <Drawer open={true} onClose={onClose} title="Inspector" side="right" blocking={true}>
        <div>Inspector content</div>
      </Drawer>,
    );
    // Close then reopen in blocking mode
    rerender(
      <Drawer open={false} onClose={onClose} title="Inspector" side="right" blocking={true}>
        <div>Inspector content</div>
      </Drawer>,
    );
    rerender(
      <Drawer open={true} onClose={onClose} title="Inspector" side="right" blocking={true}>
        <div>Inspector content</div>
      </Drawer>,
    );
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(dialog).toHaveAttribute('data-side', 'right');
  });

  it('PopoverMenu toggles popover="auto" panel via popoverTarget and closes on select', () => {
    const onSelect = vi.fn();
    render(
      <PopoverMenu
        triggerLabel="Switch Tenant"
        items={[
          { id: 'default', label: 'Default Tenant' },
          { id: 'prod-eu', label: 'Production EU' },
        ]}
        onSelect={onSelect}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Switch Tenant' });
    const targetId = trigger.getAttribute('popovertarget');
    expect(targetId).toBeTruthy();

    const panel = document.getElementById(targetId!) as HTMLElement;
    expect(panel).toHaveAttribute('popover', 'auto');
    expect(panel).not.toHaveAttribute('data-popover-open');

    fireEvent.click(trigger);
    expect(panel).toHaveAttribute('data-popover-open', 'true');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Production EU' }));
    expect(onSelect).toHaveBeenCalledWith({ id: 'prod-eu', label: 'Production EU' });
    expect(panel).not.toHaveAttribute('data-popover-open');
  });

  it('ToastRegion renders accessible live-region notifications and handles dismiss', () => {
    const onDismiss = vi.fn();
    const toasts: ToastItem[] = [
      { id: 't-1', title: 'Connection verified', description: 'Latency 4.2 ms', tone: 'ok' },
      { id: 't-2', title: 'Rate limit warning', tone: 'warn' },
    ];

    render(<ToastRegion toasts={toasts} onDismiss={onDismiss} />);

    const region = screen.getByRole('status');
    expect(region).toHaveAttribute('aria-live', 'polite');
    expect(screen.getByText('Connection verified')).toBeInTheDocument();
    expect(screen.getByText('Latency 4.2 ms')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss Connection verified' }));
    expect(onDismiss).toHaveBeenCalledWith('t-1');
  });

  it('StatusPill, Icon, HummingbirdLogo, and KpiSparkCard render cleanly with zero external URLs', () => {
    const { container } = render(
      <div>
        <StatusPill tone="ok" label="All systems operational" pulse />
        <StatusPill tone="info" label="Air-gapped" />
        <Icon name="topology" size={20} />
        <HummingbirdLogo size={32} />
        <Sparkline values={[12, 18, 15, 24, 21]} label="CPU trend" />
        <KpiSparkCard
          label="Monitored Hosts"
          value="1,248"
          delta="99.4% online"
          deltaTone="ok"
          icon="hosts"
          sparkline={[98, 99, 99.1, 99.4]}
        />
      </div>,
    );

    expect(screen.getByText('All systems operational')).toBeInTheDocument();
    expect(screen.getByText('Air-gapped')).toBeInTheDocument();
    expect(screen.getByText('Monitored Hosts')).toBeInTheDocument();
    expect(screen.getByText('1,248')).toBeInTheDocument();
    expect(screen.getByText('99.4% online')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'CPU trend' })).toBeInTheDocument();

    const svgs = container.querySelectorAll('svg');
    expect(svgs.length).toBeGreaterThanOrEqual(4);
    expect(container.innerHTML).not.toMatch(/https?:\/\//i);
  });

  it('CommandPalette filters items, supports ArrowDown/ArrowUp/Enter, and closes on Esc', () => {
    const onSelect = vi.fn();
    const onClose = vi.fn();
    const items: CommandItem[] = [
      { id: 'metrics', label: 'Live Metrics', group: 'Observe', keywords: ['cpu', 'charts'], icon: 'metrics' },
      { id: 'hosts', label: 'Host Inventory', group: 'Observe', keywords: ['servers', 'nodes'], icon: 'hosts' },
      { id: 'topology', label: 'Topology', group: 'Command', keywords: ['cmdb', 'graph'], icon: 'topology' },
    ];

    render(<CommandPalette open={true} onClose={onClose} items={items} onSelect={onSelect} />);

    const dialog = document.querySelector('dialog') as HTMLDialogElement;
    expect(dialog).toHaveAttribute('open');
    expect(dialog).toHaveAttribute('closedby', 'any');

    const input = screen.getByRole('combobox', { name: 'Search commands' });
    expect(input).toHaveFocus();

    fireEvent.change(input, { target: { value: 'cmdb' } });
    expect(screen.getByText('Topology')).toBeInTheDocument();
    expect(screen.queryByText('Live Metrics')).not.toBeInTheDocument();

    // Clear filter and test keyboard navigation
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith(items[1]);
    expect(onClose).toHaveBeenCalledTimes(1);

    // Escape closes dialog
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
