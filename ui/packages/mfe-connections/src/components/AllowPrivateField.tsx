import * as stylex from '@stylexjs/stylex';
import { connectionsStyles } from '../connections.stylex';

export interface AllowPrivateFieldProps {
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
  disabled?: boolean;
}

export function AllowPrivateField({
  checked,
  onChange,
  disabled = false,
}: AllowPrivateFieldProps) {
  return (
    <div {...stylex.props(connectionsStyles.formStack)}>
      <label {...stylex.props(connectionsStyles.checkboxRow)}>
        <input
          type="checkbox"
          aria-label="Allow private/RFC1918 network targets"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span>Allow private/RFC1918 network targets</span>
      </label>
      <div {...stylex.props(connectionsStyles.warningNote)}>
        Cloud metadata &amp; link-local IPs (169.254.0.0/16, fd00:ec2::254, 0.0.0.0/8) remain
        blocked even when enabled.
      </div>
    </div>
  );
}
