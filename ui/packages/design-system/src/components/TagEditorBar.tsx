import React, { useState } from 'react';
import * as stylex from '@stylexjs/stylex';
import { Badge, Button, Input, Select } from '../primitives/Controls';
import { Icon } from '../primitives/Icon';

export interface TagTeamOption {
  id: string;
  name: string;
}

export interface TagEditorBarProps {
  tags: string[];
  ownerTeam?: string;
  teams?: TagTeamOption[];
  maxTags?: number;
  maxLength?: number;
  disabled?: boolean;
  onChange: (next: { tags: string[]; ownerTeam?: string }) => void;
  onFilterTagClick?: (tag: string) => void;
}

const DEFAULT_MAX_TAGS = 16;
const DEFAULT_MAX_LENGTH = 128;

const styles = stylex.create({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: '0.5rem',
  },
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.5rem',
    flexWrap: 'wrap',
  },
  chips: {
    display: 'flex',
    alignItems: 'center',
    gap: '0.375rem',
    flexWrap: 'wrap',
  },
  chip: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.25rem',
  },
  removeBtn: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    color: 'inherit',
    cursor: 'pointer',
    padding: '0 0.125rem',
    fontSize: '0.75rem',
    lineHeight: 1,
  },
  error: {
    margin: 0,
    fontSize: '0.75rem',
    color: 'var(--hb-text-danger, #f87171)',
  },
});

export function isValidKeyValueTag(raw: string, maxLength = DEFAULT_MAX_LENGTH): boolean {
  const trimmed = raw.trim();
  const eqIdx = trimmed.indexOf('=');
  if (eqIdx <= 0 || eqIdx === trimmed.length - 1) return false;
  const key = trimmed.slice(0, eqIdx).trim();
  const val = trimmed.slice(eqIdx + 1).trim();
  if (!key || !val) return false;
  return key.length <= maxLength && val.length <= maxLength;
}

export const TagEditorBar: React.FC<TagEditorBarProps> = ({
  tags,
  ownerTeam = '',
  teams = [],
  maxTags = DEFAULT_MAX_TAGS,
  maxLength = DEFAULT_MAX_LENGTH,
  disabled = false,
  onChange,
  onFilterTagClick,
}) => {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleAdd = () => {
    const normalized = draft.trim();
    if (!normalized) return;
    if (tags.length >= maxTags) {
      setError(`Maximum ${maxTags} tags allowed`);
      return;
    }
    if (!isValidKeyValueTag(normalized, maxLength)) {
      setError(`Use key=value format (max ${maxLength} chars each)`);
      return;
    }
    if (tags.includes(normalized)) {
      setError('Tag already exists');
      return;
    }
    setError(null);
    setDraft('');
    onChange({ tags: [...tags, normalized], ownerTeam });
  };

  const handleRemove = (tagToRemove: string) => {
    onChange({
      tags: tags.filter((t) => t !== tagToRemove),
      ownerTeam,
    });
  };

  return (
    <div {...stylex.props(styles.root)} data-testid="tag-editor-bar">
      <div {...stylex.props(styles.chips)}>
        {tags.map((tag) => (
          <span key={tag} {...stylex.props(styles.chip)}>
            <Badge tone="info">
              {onFilterTagClick ? (
                <button
                  type="button"
                  {...stylex.props(styles.removeBtn)}
                  onClick={() => onFilterTagClick(tag)}
                  title={`Filter by tag:${tag}`}
                >
                  {tag}
                </button>
              ) : (
                tag
              )}
              {!disabled ? (
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  {...stylex.props(styles.removeBtn)}
                  onClick={() => handleRemove(tag)}
                >
                  ×
                </button>
              ) : null}
            </Badge>
          </span>
        ))}
      </div>

      {!disabled ? (
        <div {...stylex.props(styles.row)}>
          <Input
            aria-label="Add key=value tag"
            placeholder="env=prod"
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
          />
          <Button type="button" variant="secondary" onClick={handleAdd}>
            <Icon name="plus" size={14} /> Add Tag
          </Button>
          {teams.length > 0 ? (
            <Select
              aria-label="Owner team"
              value={ownerTeam}
              onChange={(e) =>
                onChange({ tags, ownerTeam: e.target.value || undefined })
              }
            >
              <option value="">Unassigned team</option>
              {teams.map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" {...stylex.props(styles.error)}>
          {error}
        </p>
      ) : null}
    </div>
  );
};
