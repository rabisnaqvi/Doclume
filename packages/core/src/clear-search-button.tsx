import React, { type RefObject } from 'react';
import type { FindApi } from './react.js';

interface ClearSearchButtonProps {
  find: FindApi;
  inputRef: RefObject<HTMLInputElement | null>;
}

export function ClearSearchButton({ find, inputRef }: ClearSearchButtonProps) {
  if (!find.query) return null;

  return (
    <button
      type="button"
      className="doclume-search-clear"
      aria-label="Clear search"
      title="Clear search"
      onClick={() => {
        find.clear();
        inputRef.current?.focus();
      }}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
        <circle cx="8" cy="8" r="6.5" />
        <path d="M6 6l4 4m0-4-4 4" strokeLinecap="round" />
      </svg>
    </button>
  );
}
