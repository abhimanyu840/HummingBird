import { useEffect, useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Input, Select } from '@hummingbird/design-system';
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
  label = 'Secret Reference',
}: SecretRefFieldProps) {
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
          <option value="none">None (No secret ref)</option>
          <option value="vault">Vault KV v2 Key</option>
          <option value="env">Environment Variable (env:HUMMINGBIRD_*)</option>
        </Select>
      </label>

      {mode !== 'none' ? (
        <label {...stylex.props(connectionsStyles.fieldLabel)}>
          <span>{mode === 'vault' ? 'Vault KV v2 Path' : 'Environment Variable Pointer'}</span>
          <Input
            aria-label="Secret Ref"
            value={value}
            disabled={disabled}
            onChange={(e) => onChange(e.target.value)}
            placeholder={
              mode === 'vault' ? 'prod/clickhouse-token' : 'env:HUMMINGBIRD_API_TOKEN'
            }
          />
          {error ? (
            <p role="alert" {...stylex.props(connectionsStyles.fieldError)}>
              {error}
            </p>
          ) : (
            <p {...stylex.props(connectionsStyles.fieldHint)}>
              Pointer only (Vault KV v2 key or env:HUMMINGBIRD_*). Never paste raw secrets,
              Bearer tokens, or PEM keys.
            </p>
          )}
        </label>
      ) : (
        <p {...stylex.props(connectionsStyles.fieldHint)}>
          No credential pointer attached. Select Vault KV v2 or env:HUMMINGBIRD_* if required.
        </p>
      )}
    </div>
  );
}
