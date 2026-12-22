import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import { useTodayKey } from '../../packages/core/src/react.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('useTodayKey', () => {
  let host: HTMLDivElement;
  let reactRoot: Root;
  let today = '';

  function Probe() {
    today = useTodayKey();
    return null;
  }

  beforeEach(() => {
    host = document.createElement('div');
    document.body.append(host);
    reactRoot = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => reactRoot.unmount());
    host.remove();
    vi.useRealTimers();
  });

  it('should roll over to the next local day after midnight', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 5, 23, 59, 40));
    await act(async () => {
      reactRoot.render(createElement(Probe));
    });
    expect(today).toBe('2026-01-05');

    await act(async () => {
      vi.advanceTimersByTime(30_000);
    });
    expect(today).toBe('2026-01-06');
  });
});
