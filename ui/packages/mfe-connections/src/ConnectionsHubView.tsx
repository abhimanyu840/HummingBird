import { useCallback, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Button,
  Card,
  ToastRegion,
  type ToastItem,
} from '@hummingbird/design-system';
import { tokens } from '@hummingbird/design-system/tokens.stylex';
import { useAppSelector } from '@hummingbird/shell';

type TracerTab = 'databases' | 'connectors' | 'telemetry' | 'agents' | 'ai';

const TABS: ReadonlyArray<{ id: TracerTab; label: string }> = [
  { id: 'databases', label: 'Databases & Storage' },
  { id: 'connectors', label: 'Enterprise Connectors & Collectors' },
  { id: 'telemetry', label: 'Universal Telemetry Studio' },
  { id: 'agents', label: 'Agent Onboarding & Fleet' },
  { id: 'ai', label: 'AI & LLM Engine' },
];

const styles = stylex.create({
  stack: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spaceLg,
  },
  toolbar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spaceMd,
  },
  title: {
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    fontSize: '16px',
    fontWeight: 700,
    color: tokens.textPrimary,
  },
  tabRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: tokens.spaceSm,
  },
  demoBanner: {
    paddingBlock: tokens.spaceSm,
    paddingInline: tokens.spaceMd,
    borderRadius: tokens.radiusMd,
    backgroundColor: tokens.statusWarnSoft,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.statusWarn,
    color: tokens.statusWarn,
    fontSize: '13px',
    fontWeight: 600,
  },
  bodyText: {
    marginTop: 0,
    marginRight: 0,
    marginBottom: 0,
    marginLeft: 0,
    fontSize: '13px',
    color: tokens.textSecondary,
  },
});

export function ConnectionsHubView() {
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const [activeTab, setActiveTab] = useState<TracerTab>('databases');
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <div {...stylex.props(styles.stack)}>
      <div {...stylex.props(styles.toolbar)}>
        <h2 {...stylex.props(styles.title)}>
          Guided Integrations, Discovery &amp; Credential Hub
        </h2>
      </div>

      {dataMode === 'demo' ? (
        <div role="status" {...stylex.props(styles.demoBanner)}>
          Pitch Demo Mode — simulated local state
        </div>
      ) : null}

      <div role="tablist" aria-label="Integrations Hub Sections" {...stylex.props(styles.tabRow)}>
        {TABS.map((tab) => (
          <Button
            key={tab.id}
            role="tab"
            aria-selected={activeTab === tab.id}
            variant={activeTab === tab.id ? 'primary' : 'secondary'}
            onClick={() => setActiveTab(tab.id)}
          >
            {tab.label}
          </Button>
        ))}
      </div>

      <Card>
        <p {...stylex.props(styles.bodyText)}>
          Active section: {TABS.find((t) => t.id === activeTab)?.label}
        </p>
      </Card>

      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
