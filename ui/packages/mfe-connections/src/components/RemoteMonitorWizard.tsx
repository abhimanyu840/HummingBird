import { useCallback, useEffect, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import {
  Badge,
  Button,
  Input,
  Modal,
  StatusPill,
} from '@hummingbird/design-system';
import { serializeApiError, useAppDispatch, useAppSelector } from '@hummingbird/shell';
import {
  createConnector,
  testConnectorConnection,
  upsertPollTarget,
  type ConnectorConfig,
  type ConnectorKind,
  type ConnectorTestResult,
  type PollTarget,
} from '../connectionsApi';
import { setConnectors, setPollTargets } from '../connectionsSlice';
import { connectionsStyles } from '../connections.stylex';
import { validateEndpointUrl, validateSecretRef } from '../validation';
import { AllowPrivateField } from './AllowPrivateField';
import { SecretRefField } from './SecretRefField';

export type RemoteSourceType = 'snmp' | 'winrm' | 'ssh' | 'rest_redfish' | 'cloud';

export interface RemoteMonitorWizardProps {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

const SOURCE_TYPES: ReadonlyArray<{
  id: RemoteSourceType;
  label: string;
  description: string;
  connectorKind: ConnectorKind;
  placeholderUrl: string;
  allowedSchemes: readonly string[];
}> = [
  {
    id: 'snmp',
    label: 'SNMP device',
    description: 'Switches, routers, UPS, or storage appliances over SNMPv2c/v3',
    connectorKind: 'snmp',
    placeholderUrl: 'https://switch-core-01.corp.internal:161',
    allowedSchemes: ['http', 'https', 'snmp', 'udp', 'tcp'],
  },
  {
    id: 'winrm',
    label: 'Windows via WinRM',
    description: 'Agentless Windows Server monitoring over WinRM / HTTPS',
    connectorKind: 'winrm',
    placeholderUrl: 'https://win-app-01.corp.internal:5986',
    allowedSchemes: ['http', 'https', 'winrm'],
  },
  {
    id: 'ssh',
    label: 'Linux via SSH',
    description: 'Agentless Linux/Unix host polling over SSH',
    connectorKind: 'ssh',
    placeholderUrl: 'ssh://linux-edge-01.corp.internal:22',
    allowedSchemes: ['http', 'https', 'ssh', 'tcp'],
  },
  {
    id: 'rest_redfish',
    label: 'REST / Redfish',
    description: 'BMC / iDRAC / iLO / custom JSON REST polling target',
    connectorKind: 'otlp',
    placeholderUrl: 'https://bmc-node-01.corp.internal',
    allowedSchemes: ['http', 'https'],
  },
  {
    id: 'cloud',
    label: 'Cloud account',
    description: 'AWS, Azure, GCP, or private cloud telemetry collector',
    connectorKind: 'cloud',
    placeholderUrl: 'https://monitoring.amazonaws.com',
    allowedSchemes: ['http', 'https'],
  },
];

const EMPTY_CONNECTORS: ConnectorConfig[] = [];
const EMPTY_TARGETS: PollTarget[] = [];

function formatConnectionGuidance(rawError: string | null): string {
  const base = rawError ?? 'Target is unreachable.';
  return `${base} Check DNS resolution, firewall ports, TLS trust, and your Secret Ref permissions.`;
}

export function RemoteMonitorWizard({ open, onClose, onSaved }: RemoteMonitorWizardProps) {
  const dispatch = useAppDispatch();
  const token = useAppSelector((s) => s.auth.token);
  const dataMode = useAppSelector((s) => s.uiShell.dataMode);
  const connectors = useAppSelector((s) => s.connections?.connectors ?? EMPTY_CONNECTORS);
  const pollTargets = useAppSelector((s) => s.connections?.pollTargets ?? EMPTY_TARGETS);

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [sourceType, setSourceType] = useState<RemoteSourceType>('snmp');
  const [name, setName] = useState('');
  const [endpointUrl, setEndpointUrl] = useState('');
  const [endpointPath, setEndpointPath] = useState('/redfish/v1/Chassis/1/Power');
  const [pollIntervalSec, setPollIntervalSec] = useState('60');
  const [secretRef, setSecretRef] = useState('');
  const [allowPrivate, setAllowPrivate] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectorTestResult | null>(null);
  const [saving, setSaving] = useState(false);

  const resetWizard = useCallback(() => {
    setStep(1);
    setSourceType('snmp');
    setName('');
    setEndpointUrl('');
    setEndpointPath('/redfish/v1/Chassis/1/Power');
    setPollIntervalSec('60');
    setSecretRef('');
    setAllowPrivate(false);
    setFormError(null);
    setTesting(false);
    setTestResult(null);
    setSaving(false);
  }, []);

  useEffect(() => {
    if (!open) {
      resetWizard();
    }
  }, [open, resetWizard]);

  const selectedMeta = SOURCE_TYPES.find((item) => item.id === sourceType) ?? SOURCE_TYPES[0];

  const validateDetails = (): string | null => {
    if (!name.trim()) {
      return 'Connection name is required';
    }
    const urlErr = validateEndpointUrl(endpointUrl, {
      allowedSchemes: selectedMeta.allowedSchemes,
    });
    if (urlErr) {
      return urlErr;
    }
    const secErr = validateSecretRef(secretRef);
    if (secErr) {
      return secErr;
    }
    if (sourceType === 'rest_redfish') {
      const parsedInterval = Number.parseInt(pollIntervalSec, 10);
      if (!Number.isFinite(parsedInterval) || parsedInterval < 5) {
        return 'Poll interval must be at least 5 seconds';
      }
    }
    return null;
  };

  const handleNextToTest = () => {
    const err = validateDetails();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError(null);
    setTestResult(null);
    setStep(3);
  };

  const handleTestConnection = async () => {
    setFormError(null);
    setTesting(true);
    try {
      if (dataMode === 'demo') {
        setTestResult({
          status: 'healthy',
          latency_ms: 18,
          checked_at: new Date().toISOString(),
          resolved_ip: '10.20.30.40',
          error: null,
        });
        return;
      }

      const res = await testConnectorConnection(token, {
        kind: selectedMeta.connectorKind,
        base_url: endpointUrl.trim(),
        secret_ref: secretRef.trim(),
        allow_private: allowPrivate,
      });
      setTestResult(res);
    } catch (err) {
      const serialized = serializeApiError(err);
      setTestResult({
        status: 'unreachable',
        latency_ms: null,
        checked_at: new Date().toISOString(),
        error: serialized.detail ?? 'Connection test failed',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async () => {
    const err = validateDetails();
    if (err) {
      setFormError(err);
      return;
    }

    setFormError(null);
    setSaving(true);
    try {
      const trimmedName = name.trim();
      const trimmedUrl = endpointUrl.trim();
      const trimmedSecret = secretRef.trim();

      if (sourceType === 'rest_redfish') {
        const parsedInterval = Number.parseInt(pollIntervalSec, 10) || 60;
        const slugId = trimmedName.toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
        if (dataMode === 'demo') {
          const demoTarget: PollTarget = {
            id: `demo-target-${Date.now()}`,
            site_id: 'default-site',
            target_id: slugId || 'redfish-target',
            profile_id: 'preset-redfish',
            base_url: trimmedUrl,
            endpoint_path: endpointPath.trim() || '/',
            secret_ref: trimmedSecret,
            allow_private: allowPrivate,
            interval_sec: parsedInterval,
            enabled: true,
          };
          dispatch(setPollTargets([...pollTargets, demoTarget]));
        } else {
          const created = await upsertPollTarget(
            {
              site_id: 'default-site',
              target_id: slugId || 'redfish-target',
              profile_id: 'preset-redfish',
              base_url: trimmedUrl,
              endpoint_path: endpointPath.trim() || '/',
              secret_ref: trimmedSecret,
              allow_private: allowPrivate,
              interval_sec: parsedInterval,
              enabled: true,
            },
            token,
          );
          dispatch(setPollTargets([...pollTargets, created]));
        }
      } else if (dataMode === 'demo') {
        const demoConn: ConnectorConfig = {
          id: `demo-conn-${Date.now()}`,
          tenant_id: 'default',
          kind: selectedMeta.connectorKind,
          name: trimmedName,
          base_url: trimmedUrl,
          secret_ref: trimmedSecret,
          has_secret: Boolean(trimmedSecret),
          allow_private: allowPrivate,
          enabled: true,
          last_sync_at: new Date().toISOString(),
          last_status: testResult?.status === 'healthy' ? 'healthy' : 'unconfigured',
        };
        dispatch(setConnectors([...connectors, demoConn]));
      } else {
        const created = await createConnector(
          {
            kind: selectedMeta.connectorKind,
            name: trimmedName,
            base_url: trimmedUrl,
            secret_ref: trimmedSecret,
            allow_private: allowPrivate,
            enabled: true,
          },
          token,
        );
        dispatch(setConnectors([...connectors, created]));
      }

      onSaved?.();
      resetWizard();
      onClose();
    } catch (err) {
      const serialized = serializeApiError(err);
      setFormError(serialized.detail ?? 'Failed to save connection');
    } finally {
      setSaving(false);
    }
  };

  const handleClose = () => {
    if (!saving) {
      resetWizard();
      onClose();
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Monitor without installing anything"
      description="Connect agentless devices, OS targets, REST/Redfish endpoints, or cloud accounts using secret references."
      size="lg"
      footer={
        <div {...stylex.props(connectionsStyles.actions)}>
          {step === 1 ? (
            <>
              <Button type="button" variant="secondary" onClick={handleClose}>
                Cancel
              </Button>
              <Button type="button" variant="primary" onClick={() => setStep(2)}>
                Continue
              </Button>
            </>
          ) : step === 2 ? (
            <>
              <Button type="button" variant="secondary" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button type="button" variant="primary" onClick={handleNextToTest}>
                Continue to test
              </Button>
            </>
          ) : (
            <>
              <Button
                type="button"
                variant="secondary"
                disabled={saving}
                onClick={() => setStep(2)}
              >
                Back
              </Button>
              <Button
                type="button"
                variant="primary"
                disabled={saving}
                onClick={() => void handleSave()}
              >
                {saving ? 'Saving...' : 'Save'}
              </Button>
            </>
          )}
        </div>
      }
    >
      <div {...stylex.props(connectionsStyles.formStack)}>
        <div {...stylex.props(connectionsStyles.actions)}>
          <Badge tone={step === 1 ? 'ok' : 'neutral'}>1. Choose type</Badge>
          <Badge tone={step === 2 ? 'ok' : 'neutral'}>2. Connection details</Badge>
          <Badge tone={step === 3 ? 'ok' : 'neutral'}>3. Test &amp; Save</Badge>
        </div>

        {formError ? (
          <div role="alert" {...stylex.props(connectionsStyles.errorBanner)}>
            {formError}
          </div>
        ) : null}

        {step === 1 ? (
          <div
            role="radiogroup"
            aria-label="Remote Monitoring Type"
            {...stylex.props(connectionsStyles.formStack)}
          >
            {SOURCE_TYPES.map((item) => (
              <label key={item.id} {...stylex.props(connectionsStyles.checkboxRow)}>
                <input
                  type="radio"
                  name="remote-source-type"
                  value={item.id}
                  checked={sourceType === item.id}
                  onChange={() => setSourceType(item.id)}
                />
                <span>
                  <strong>{item.label}</strong> — {item.description}
                </span>
              </label>
            ))}
          </div>
        ) : null}

        {step === 2 ? (
          <div {...stylex.props(connectionsStyles.formStack)}>
            <label {...stylex.props(connectionsStyles.fieldLabel)}>
              <span>Name</span>
              <Input
                aria-label="Remote Monitor Name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={`${selectedMeta.label} Prod`}
              />
            </label>

            <label {...stylex.props(connectionsStyles.fieldLabel)}>
              <span>Endpoint URL</span>
              <Input
                aria-label="Remote Monitor Endpoint URL"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                placeholder={selectedMeta.placeholderUrl}
              />
            </label>

            {sourceType === 'rest_redfish' ? (
              <div {...stylex.props(connectionsStyles.formGrid)}>
                <label {...stylex.props(connectionsStyles.fieldLabel)}>
                  <span>Endpoint Path</span>
                  <Input
                    aria-label="Redfish Endpoint Path"
                    value={endpointPath}
                    onChange={(e) => setEndpointPath(e.target.value)}
                    placeholder="/redfish/v1/Chassis/1/Power"
                  />
                </label>
                <label {...stylex.props(connectionsStyles.fieldLabel)}>
                  <span>Poll Interval (seconds)</span>
                  <Input
                    aria-label="Poll Interval Seconds"
                    type="number"
                    min={5}
                    value={pollIntervalSec}
                    onChange={(e) => setPollIntervalSec(e.target.value)}
                  />
                </label>
              </div>
            ) : null}

            <AllowPrivateField checked={allowPrivate} onChange={setAllowPrivate} />

            <SecretRefField value={secretRef} onChange={setSecretRef} />
          </div>
        ) : null}

        {step === 3 ? (
          <div {...stylex.props(connectionsStyles.formStack)}>
            <p {...stylex.props(connectionsStyles.bodyText)}>
              Verify connectivity to <strong>{name}</strong> (<code>{endpointUrl}</code>) before
              saving.
            </p>

            <div {...stylex.props(connectionsStyles.actions)}>
              <Button
                type="button"
                variant="secondary"
                disabled={testing}
                onClick={() => void handleTestConnection()}
              >
                {testing ? 'Testing connection...' : 'Test connection'}
              </Button>
            </div>

            {testResult ? (
              testResult.status === 'healthy' ? (
                <div role="status" {...stylex.props(connectionsStyles.cardRow)}>
                  <div>
                    <StatusPill tone="ok" label="Healthy" />
                    <p {...stylex.props(connectionsStyles.itemTitle)}>
                      Connection succeeded
                      {testResult.latency_ms !== null ? ` (${testResult.latency_ms} ms)` : ''}
                    </p>
                    {testResult.resolved_ip ? (
                      <p {...stylex.props(connectionsStyles.itemMeta)}>
                        Resolved IP: {testResult.resolved_ip}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div role="alert" {...stylex.props(connectionsStyles.errorBanner)}>
                  <StatusPill tone="crit" label="Unreachable" />{' '}
                  {formatConnectionGuidance(testResult.error)}
                </div>
              )
            ) : null}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
