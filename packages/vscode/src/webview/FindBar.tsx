import React, { useEffect, useRef } from 'react';
import { FindControls, type FindApi } from '@doclume/core/react';

interface FindBarProps {
  find: FindApi;
  onClose: () => void;
  /** Bump to re-focus and select the input (Cmd/Ctrl+F while the bar is already open). */
  focusNonce: number;
}

export function FindBar({ find, onClose, focusNonce }: FindBarProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusNonce]);

  return (
    <div className="vsc-find search" role="search" aria-label="Find in preview">
      <FindControls
        find={find}
        inputRef={inputRef}
        label="Find in preview"
        type="text"
        onClose={onClose}
        onEscape={onClose}
      />
    </div>
  );
}
