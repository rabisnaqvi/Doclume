import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement, createRef, type RefObject } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react-dom/test-utils';
import {
  FEEDBACK_COMPOSER_BASE,
  FEEDBACK_MIN_DWELL_MS,
  feedbackComposerUrl,
  readingProgress,
} from '../../packages/core/src/feedback.js';
import {
  FeedbackPrompt,
  useFeedbackTrigger,
} from '../../packages/core/src/feedback-prompt.js';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('readingProgress', () => {
  it('should be 0 at article top and 1 at article end', () => {
    expect(readingProgress(800, 1000, 800)).toBe(0);
    expect(readingProgress(-200, 1000, 800)).toBe(1);
    expect(readingProgress(0, 1000, 800)).toBeCloseTo(0.8);
  });

  it('should treat a zero-height article as fully read', () => {
    expect(readingProgress(0, 0, 800)).toBe(1);
  });
});

describe('feedbackComposerUrl', () => {
  it('should expose the bare composer base for static links', () => {
    expect(FEEDBACK_COMPOSER_BASE).toBe(
      'https://github.com/rabisnaqvi/doclume/discussions/new?category=feedback',
    );
  });

  it('should prefill a per-thumb body naming the host', () => {
    const up = feedbackComposerUrl('up', 'web');
    expect(up).toContain('category=feedback&body=');
    expect(decodeURIComponent(up.split('&body=')[1]!)).toBe(
      'What worked well while reading in Doclume.\n\nHost - web',
    );
    const down = feedbackComposerUrl('down', 'vscode');
    expect(decodeURIComponent(down.split('&body=')[1]!)).toBe(
      'What could be better in Doclume.\n\nHost - vscode',
    );
    // Reserved-char escapes survive decodeURI literally; the body must contain none.
    for (const url of [up, down]) {
      expect(decodeURI(url.split('&body=')[1]!)).toBe(decodeURIComponent(url.split('&body=')[1]!));
    }
  });
});

describe('useFeedbackTrigger', () => {
  let host: HTMLDivElement;
  let reactRoot: Root;
  let shown = false;
  let article: HTMLElement | null = null;

  type ProbeOpts = {
    words: number;
    enabled?: boolean;
    resetKey?: string;
    rectTop?: number;
    rectHeight?: number;
    dwellMinProgress?: number;
    scrollPath?: boolean;
  };

  /* Hoisted: rerenders must hit the same component instance or hook state resets spuriously. */
  function Probe({ words, enabled, resetKey, dwellMinProgress, scrollPath, rootRef }: ProbeOpts & { rootRef: RefObject<Element | null> }) {
    shown = useFeedbackTrigger({ articleRef: rootRef, words, enabled, resetKey, dwellMinProgress, scrollPath });
    return createElement('article', {
      ref: (el: HTMLElement | null) => {
        (rootRef as { current: Element | null }).current = el;
        article = el;
      },
    });
  }

  let rootRef: RefObject<Element | null>;

  const render = (opts: ProbeOpts): void => {
    act(() => reactRoot.render(createElement(Probe, { ...opts, rootRef })));
  };

  const mount = (opts: ProbeOpts): void => {
    rootRef = createRef<Element>() as RefObject<Element | null>;
    render(opts);
    if (article) {
      // jsdom has no layout: mock the rect (default: fully scrolled through, progress clamps to 1).
      const top = opts.rectTop ?? -5000;
      const height = opts.rectHeight ?? 5000;
      vi.spyOn(article, 'getBoundingClientRect').mockReturnValue({
        top, bottom: top + height, height, width: 100, x: 0, y: top,
        left: 0, right: 100, toJSON: () => ({}),
      } as DOMRect);
    }
  };

  const advance = (ms: number): void => {
    act(() => {
      vi.advanceTimersByTime(ms);
    });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    shown = false;
    article = null;
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    host = document.createElement('div');
    document.body.appendChild(host);
    reactRoot = createRoot(host);
  });

  afterEach(() => {
    act(() => reactRoot.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('should fire on reaching the end without waiting for dwell', () => {
    mount({ words: 300 });
    advance(500);
    expect(shown).toBe(true);
  });

  it('should fire after minimum dwell at halfway progress', () => {
    const height = 5000;
    // progress 0.5: (viewportHeight - top) / height = 0.5
    mount({ words: 300, rectTop: window.innerHeight - height / 2, rectHeight: height });
    advance(FEEDBACK_MIN_DWELL_MS - 500);
    expect(shown).toBe(false);
    advance(500);
    expect(shown).toBe(true);
  });

  it('should not fire on load when the whole document fits the screen', () => {
    mount({ words: 300, rectTop: 100, rectHeight: 400 });
    advance(500);
    expect(shown).toBe(false);
    advance(FEEDBACK_MIN_DWELL_MS);
    expect(shown).toBe(true);
  });

  it('should not fire below the word gate', () => {
    mount({ words: 299 });
    advance(FEEDBACK_MIN_DWELL_MS * 2);
    expect(shown).toBe(false);
  });

  it('should not fire while disabled', () => {
    mount({ words: 5000, enabled: false });
    advance(FEEDBACK_MIN_DWELL_MS * 2);
    expect(shown).toBe(false);
  });

  it('should reset when the document epoch changes', () => {
    mount({ words: 5000, resetKey: 'a' });
    advance(500);
    expect(shown).toBe(true);
    render({ words: 5000, resetKey: 'b' });
    expect(shown).toBe(false);
    advance(500);
    expect(shown).toBe(true);
  });

  it('should not bank dwell below halfway progress', () => {
    const height = 5000;
    mount({ words: 300, rectTop: window.innerHeight - height / 4, rectHeight: height });
    advance(FEEDBACK_MIN_DWELL_MS * 2);
    expect(shown).toBe(false);
  });

  it('should not fire while the document is hidden', () => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    mount({ words: 5000 });
    advance(2_000);
    expect(shown).toBe(false);
  });

  it('should fire on dwell at any depth in dwell-only usage mode', () => {
    const height = 5000;
    // Progress 0.25 — below the feedback halfway bar, fine for usage counting.
    mount({
      words: 300,
      rectTop: window.innerHeight - height / 4,
      rectHeight: height,
      dwellMinProgress: 0,
      scrollPath: false,
    });
    advance(FEEDBACK_MIN_DWELL_MS - 500);
    expect(shown).toBe(false);
    advance(500);
    expect(shown).toBe(true);
  });

  it('should not fire from the scroll path when scrollPath is off', () => {
    mount({ words: 300, scrollPath: false });
    advance(500);
    expect(shown).toBe(false);
    advance(FEEDBACK_MIN_DWELL_MS);
    expect(shown).toBe(true);
  });

  it('should pause dwell while disabled and resume after', () => {
    const height = 5000;
    const halfway = { words: 300, rectTop: window.innerHeight - height / 2, rectHeight: height };
    mount({ ...halfway, enabled: true });
    advance(15_000);
    render({ ...halfway, enabled: false });
    advance(FEEDBACK_MIN_DWELL_MS * 2);
    expect(shown).toBe(false);
    render({ ...halfway, enabled: true });
    advance(FEEDBACK_MIN_DWELL_MS - 15_000);
    expect(shown).toBe(true);
  });
});

describe('FeedbackPrompt', () => {
  let host: HTMLDivElement;
  let reactRoot: Root;

  const render = (state: 'initial' | 'up' | 'down', handlers: {
    onThumb: (t: 'up' | 'down') => void;
    onDismiss: () => void;
    onGiveFeedback: () => void;
  }): void => {
    act(() => reactRoot.render(createElement(FeedbackPrompt, { state, ...handlers })));
  };

  const button = (label: string): HTMLButtonElement =>
    host.querySelector<HTMLButtonElement>(`[aria-label="${label}"]`)!;

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    reactRoot = createRoot(host);
  });

  afterEach(() => {
    act(() => reactRoot.unmount());
    host.remove();
  });

  it('should report thumb clicks from the initial state', () => {
    const onThumb = vi.fn();
    render('initial', { onThumb, onDismiss: vi.fn(), onGiveFeedback: vi.fn() });
    expect(host.textContent).toContain('Enjoying Doclume?');
    act(() => button('Enjoying Doclume').click());
    act(() => button('Not enjoying Doclume').click());
    expect(onThumb).toHaveBeenCalledWith('up');
    expect(onThumb).toHaveBeenCalledWith('down');
  });

  it('should offer the feedback link after a down vote', () => {
    const onGiveFeedback = vi.fn();
    render('down', { onThumb: vi.fn(), onDismiss: vi.fn(), onGiveFeedback });
    expect(host.textContent).toContain('Sorry to hear that');
    const give = [...host.querySelectorAll('button')].find((b) => b.textContent?.includes('Give feedback'))!;
    act(() => give.click());
    expect(onGiveFeedback).toHaveBeenCalledTimes(1);
  });

  it('should dismiss via the close button and via Escape inside the prompt', () => {
    const onDismiss = vi.fn();
    render('initial', { onThumb: vi.fn(), onDismiss, onGiveFeedback: vi.fn() });
    act(() => button('Dismiss feedback prompt').click());
    expect(onDismiss).toHaveBeenCalledTimes(1);
    act(() => {
      host.querySelector('.feedback-prompt')!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
    });
    expect(onDismiss).toHaveBeenCalledTimes(2);
  });

  it('should announce state text and keep thumbs non-toggle', () => {
    render('initial', { onThumb: vi.fn(), onDismiss: vi.fn(), onGiveFeedback: vi.fn() });
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toContain('Enjoying Doclume?');
    expect(button('Enjoying Doclume').hasAttribute('aria-pressed')).toBe(false);
    expect(button('Not enjoying Doclume').hasAttribute('aria-pressed')).toBe(false);
    expect(button('Dismiss feedback prompt').title).toBe('Dismiss feedback prompt');
  });

  it('should move focus to Give feedback when a thumb is answered', () => {
    const handlers = { onThumb: vi.fn(), onDismiss: vi.fn(), onGiveFeedback: vi.fn() };
    render('initial', handlers);
    render('up', handlers);
    expect(document.activeElement?.textContent).toContain('Give feedback');
  });
});
