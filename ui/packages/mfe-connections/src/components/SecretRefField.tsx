import { useEffect, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Input, Select, TechnicalDetails } from '@hummingbird/design-system';
import { useI18n } from '@hummingbird/shell';
import { connectionsStyles } from '../connections.stylex';
import { detectSecretRefMode, validateSecretRef } from '../validation';

export type SecretRefMode = 'none' | 'vault' | 'env';

export interface SecretRefFieldProps {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  label?: string;
}

export function SecretRefField({
  value,
  onChange,
  disabled = false,
  label = 'Credential Reference',
}: SecretRefFieldProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<SecretRefMode>(() => detectSecretRefMode(value));

  useEffect(() => {
    if (value.trim() !== '') {
      setMode(detectSecretRefMode(value));
    }
  }, [value]);

  const error = mode === 'none' ? null : validateSecretRef(value);

  const handleModeChange = (nextMode: SecretRefMode) => {
    setMode(nextMode);
    if (nextMode === 'none') {
      onChange('');
    } else if (nextMode === 'env') {
      if (!value.trim().startsWith('env:')) {
        onChange('env:HUMMINGBIRD_');
      }
    } else if (value.trim().startsWith('env:')) {
      onChange('');
    }
  };

  return (
    <div {...stylex.props(connectionsStyles.formStack)}>
      <label {...stylex.props(connectionsStyles.fieldLabel)}>
        <span>{label}</span>
        <Select
          aria-label="Secret Pointer Type"
          value={mode}
          disabled={disabled}
          onChange={(e) => handleModeChange(e.target.value as SecretRefMode)}
        >
          <option value="none">None (No credential reference)</option>
          <option value="vault">Secret Store Key</option>
          <option value="env">Environment Variable</option>
        </Select>
      </label>

      {mode !== 'none' ? (
        <label {...stylex.props(connectionsStyles.fieldLabel)}>
          <span>{mode === 'vault' ? 'Secret Path' : 'Environment Variable Name'}</span>
          <Input
            aria-label="Secret Ref"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              mode === 'vault' ? 'prod/metrics-token' : 'env:HUMMINGBIRD_API_TOKEN'
            }
          />
          {error ? (
            <p role="alert" {...stylex.props(connectionsStyles.fieldError)}>
              {error}
            </p>
          ) : (
            <p {...stylex.props(connectionsStyles.fieldHint)}>
              Reference pointer only. Never paste raw passwords, tokens, or private keys.
            </p>
          )}
        </label>
      ) : (
        <p {...stylex.props(connectionsStyles.fieldHint)}>
          No credential reference attached. Select a secret store key or environment variable if required.
        </p>
      )}

      <TechnicalDetails
        summary={t('common.showTechnicalDetails')}
        hideSummary={t('common.hideTechnicalDetails')}
      >
        <div>
          Supported secret_ref formats: Vault KV v2 path (e.g. prod/clickhouse-token) or
          env:HUMMINGBIRD_* pointer (e.g. env:HUMMINGBIRD_API_TOKEN).
        </div>
      </TechnicalDetails>
    </div>
  );
}
