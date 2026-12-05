import { useId, useRef, type ReactNode } from 'react';
import * as stylex from '@stylexjs/stylex';
import { tokens } from '../tokens.stylex';

export interface PopoverMenuItem {
  id: string;
  label: string;
  description?: string;
  disabled?: boolean;
  danger?: boolean;
}

export interface PopoverMenuProps {
  triggerLabel: ReactNode;
  triggerAriaLabel?: string;
  items: PopoverMenuItem[];
  onSelect: (item: PopoverMenuItem) => void;
  align?: 'left' | 'right';
}

const styles = stylex.create({
  wrapper: {
    position: 'relative',
    display: 'inline-flex',
  },
  trigger: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: tokens.spaceSm,
    paddingBlock: '7px',
    paddingInline: '12px',
    borderRadius: tokens.radiusSm,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderStrong,
    backgroundColor: tokens.bgSurfaceElevated,
    color: tokens.textPrimary,
    fontSize: '13px',
    fontWeight: 500,
    fontFamily: tokens.fontSans,
    cursor: 'pointer',
    ':hover': {
      backgroundColor: tokens.bgSurfaceHover,
    },
    ':focus-visible': {
      outlineWidth: '2px',
      outlineStyle: 'solid',
      outlineColor: tokens.accentPrimary,
      outlineOffset: '2px',
    },
  },
  popoverPanel: {
    backgroundColor: tokens.bgSurfaceElevated,
    color: tokens.textPrimary,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: tokens.borderStrong,
    borderRadius: tokens.radiusMd,
    paddingTop: '4px',
    paddingRight: '4px',
    paddingBottom: '4px',
    paddingLeft: '4px',
    marginTop: '6px',
    minWidth: '210px',
    boxShadow: '0 16px 40px rgba(0, 0, 0, 0.4)',
  },
  alignRight: {
    marginLeft: 'auto',
  },
  alignLeft: {
    marginRight: 'auto',
  },
  menuList: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  menuItem: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: '2px',
    width: '100%',
    paddingBlock: '8px',
    paddingInline: '10px',
    borderRadius: tokens.radiusSm,
    borderWidth: 0,
    borderStyle: 'none',
    borderColor: 'transparent',
    backgroundColor: 'transparent',
    color: tokens.textPrimary,
    fontSize: '13px',
    fontWeight: 500,
    fontFamily: tokens.fontSans,
    textAlign: 'left',
    cursor: 'pointer',
    ':hover': {
      backgroundColor: tokens.bgSurfaceHover,
    },
    ':focus-visible': {
      outlineWidth: '2px',
      outlineStyle: 'solid',
      outlineColor: tokens.accentPrimary,
      outlineOffset: '-2px',
    },
    ':disabled': {
      opacity: 0.5,
      cursor: 'not-allowed',
    },
  },
  menuItemDanger: {
    color: tokens.statusCrit,
  },
  itemDescription: {
    fontSize: '11px',
    color: tokens.textMuted,
    fontWeight: 400,
  },
});

export function PopoverMenu({
  triggerLabel,
  triggerAriaLabel,
  items,
  onSelect,
  align = 'left',
}: PopoverMenuProps) {
  const menuId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  const handleSelect = (item: PopoverMenuItem) => {
    if (item.disabled) {
      return;
    }
    onSelect(item);
    panelRef.current?.hidePopover?.();
  };

  return (
    <div {...stylex.props(styles.wrapper)}>
      <button
        type="button"
        popoverTarget={menuId}
        aria-haspopup="menu"
        aria-label={triggerAriaLabel}
        {...stylex.props(styles.trigger)}
      >
        {triggerLabel}
      </button>
      <div
        ref={panelRef}
        id={menuId}
        popover="auto"
        {...stylex.props(
          styles.popoverPanel,
          align === 'right' ? styles.alignRight : styles.alignLeft,
        )}
      >
        <div role="menu" {...stylex.props(styles.menuList)}>
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitem"
              disabled={item.disabled}
              onClick={() => handleSelect(item)}
              {...stylex.props(styles.menuItem, item.danger && styles.menuItemDanger)}
            >
              <span>{item.label}</span>
              {item.description ? (
                <span {...stylex.props(styles.itemDescription)}>{item.description}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
