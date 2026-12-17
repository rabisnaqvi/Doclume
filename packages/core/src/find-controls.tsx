import React, { type RefObject } from 'react';
import { ClearSearchButton } from './clear-search-button.js';
import type { FindApi } from './react.js';
import type { FindOptions } from './search.js';

/** The find-bar option toggles, shared so both apps label and bind them identically. */
export const FIND_TOGGLES = [
  { key: 'caseSensitive', label: 'Aa', word: 'Case', title: 'Match case (Alt+C)', code: 'KeyC' },
  { key: 'wholeWord', label: 'ab', word: 'Word', title: 'Match whole word (Alt+W)', code: 'KeyW' },
  { key: 'regex', label: '.*', word: 'Regex', title: 'Regex (Use regular expression, Alt+R)', code: 'KeyR' },
] as const satisfies ReadonlyArray<{ key: keyof FindOptions; label: string; word: string; title: string; code: string }>;

/** The option an Alt+C / Alt+W / Alt+R keydown toggles, or null for any other key. */
export function findToggleForKey(
  e: Pick<KeyboardEvent, 'altKey' | 'metaKey' | 'ctrlKey' | 'code'>,
): keyof FindOptions | null {
  if (!e.altKey || e.metaKey || e.ctrlKey) return null;
  return FIND_TOGGLES.find((t) => t.code === e.code)?.key ?? null;
}

interface FindControlsProps {
  find: FindApi;
  inputRef: RefObject<HTMLInputElement | null>;
  label: string;
  type?: 'search' | 'text';
  onClose?: () => void;
  onEscape?: () => void;
}

export function FindControls({ find, inputRef, label, type = 'search', onClose, onEscape }: FindControlsProps) {
  return (
    <>
      <div className="search__field">
        {type === 'search' && <FindIcon path="M18 11a7 7 0 1 1-14 0 7 7 0 0 1 14 0Zm2 9-4-4" />}
        <input
          ref={inputRef}
          className="search__input"
          type={type}
          placeholder={label}
          aria-label={label}
          aria-invalid={find.error ? true : undefined}
          spellCheck={false}
          autoComplete="off"
          value={find.query}
          onChange={(e) => find.setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (e.shiftKey) find.prev();
              else find.next();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              if (onEscape) onEscape();
              else if (find.query) find.clear();
              else if (onClose) onClose();
              else e.currentTarget.blur();
            } else {
              const option = findToggleForKey(e.nativeEvent);
              if (option) {
                e.preventDefault();
                find.toggle(option);
              }
            }
          }}
        />
        <ClearSearchButton find={find} inputRef={inputRef} />
        <span className="search__count" role="status">{find.status}</span>
      </div>
      <span className="search__toggles" role="group" aria-label="Search options">
        {FIND_TOGGLES.map((toggle) => (
          <button
            key={toggle.key}
            type="button"
            aria-pressed={find.options[toggle.key]}
            aria-label={toggle.title}
            title={toggle.title}
            onClick={() => {
              find.toggle(toggle.key);
              inputRef.current?.focus();
            }}
          >
            <span className="search__symbol" aria-hidden="true" data-symbol={toggle.label} />
            <span className="search__word">{toggle.word}</span>
          </button>
        ))}
      </span>
      <button type="button" disabled={!find.count} onClick={find.prev} aria-label="Previous match" title="Previous match (Shift+Enter)">
        <FindIcon path="m6 14 6-6 6 6" />
      </button>
      <button type="button" disabled={!find.count} onClick={find.next} aria-label="Next match" title="Next match (Enter)">
        <FindIcon path="m6 10 6 6 6-6" />
      </button>
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close search" title="Close search (Escape)">
          <FindIcon path="M6 6 18 18 M18 6 6 18" />
        </button>
      )}
    </>
  );
}

function FindIcon({ path }: { path: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
