import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { FEEDBACK_MIN_DWELL_MS, FEEDBACK_MIN_DWELL_PROGRESS, FEEDBACK_MIN_PROGRESS, FEEDBACK_MIN_WORDS, readingProgress } from './feedback.js';
import type { FeedbackThumb } from './types.js';

export interface UseFeedbackTriggerOptions {
  /** The `.markdown` article element. */
  articleRef: RefObject<Element | null>;
  /** Current document word count; the prompt needs a real read, not a glance. */
  words: number;
  /** False pauses dwell accumulation (samples, focus mode, settled hosts). */
  enabled?: boolean;
  /** Change this per document to reset dwell/progress/shown. */
  resetKey?: unknown;
  /**
   * Minimum reading progress (0..1) for dwell to accumulate and fire.
   * Defaults to the feedback bar (halfway). Usage counting passes 0:
   * 30s visible on a ≥300-word document qualifies at any depth.
   */
  dwellMinProgress?: number;
  /** False disables the scrolled-to-end path, leaving dwell as the only signal. */
  scrollPath?: boolean;
}

/**
 * One-shot read trigger: fires once per `resetKey` on a ≥300-word article
 * when either signal proves a real read — scrolled ≥90% through it (past its
 * top, so a doc fitting the screen does not fire on load), or ≥30s visible
 * dwell having reached `dwellMinProgress`. Usage counting passes
 * `dwellMinProgress: 0, scrollPath: false` for the dwell-only signal.
 * Hosts own persistence — `shown` going true is the host's signal to remember
 * that an unanswered close/switch must settle as dismissed (feedback hosts).
 */
export function useFeedbackTrigger({
  articleRef,
  words,
  enabled = true,
  resetKey,
  dwellMinProgress = FEEDBACK_MIN_DWELL_PROGRESS,
  scrollPath = true,
}: UseFeedbackTriggerOptions): boolean {
  const [shown, setShown] = useState(false);
  const dwellRef = useRef(0);
  const shownRef = useRef(false);
  const optionsRef = useRef({ words, enabled, dwellMinProgress, scrollPath });
  optionsRef.current = { words, enabled, dwellMinProgress, scrollPath };

  const evaluate = useCallback((): boolean => {
    if (shownRef.current) return true;
    if (document.visibilityState !== 'visible') return false;
    const {
      words: currentWords,
      enabled: isEnabled,
      dwellMinProgress: minProgress,
      scrollPath: scrollEnabled,
    } = optionsRef.current;
    if (!isEnabled || currentWords < FEEDBACK_MIN_WORDS) return false;
    const el = articleRef.current;
    if (!el) return false;
    const rect = el.getBoundingClientRect();
    const progress = readingProgress(rect.top, rect.height, window.innerHeight);
    const reachedEnd = scrollEnabled && rect.top < 0 && progress >= FEEDBACK_MIN_PROGRESS;
    const dwelledDeep =
      dwellRef.current >= FEEDBACK_MIN_DWELL_MS && progress >= minProgress;
    if (!reachedEnd && !dwelledDeep) return false;
    shownRef.current = true;
    setShown(true);
    return true;
  }, [articleRef]);

  /* New document epoch: forget dwell and shown (layout effect: no stale-prompt flash). */
  const epochRef = useRef(resetKey);
  useLayoutEffect(() => {
    if (Object.is(epochRef.current, resetKey)) return;
    epochRef.current = resetKey;
    dwellRef.current = 0;
    shownRef.current = false;
    setShown(false);
  }, [resetKey]);

  useEffect(() => {
    const TICK_MS = 500;
    const onScroll = (): void => {
      evaluate();
    };
    const onVisibility = (): void => {
      evaluate();
    };
    const timer = window.setInterval(() => {
      const { enabled: isEnabled, words: currentWords, dwellMinProgress: minProgress } = optionsRef.current;
      const el = articleRef.current;
      if (
        isEnabled && currentWords >= FEEDBACK_MIN_WORDS && el &&
        document.visibilityState === 'visible' && !shownRef.current
      ) {
        const rect = el.getBoundingClientRect();
        if (readingProgress(rect.top, rect.height, window.innerHeight) >= minProgress) {
          dwellRef.current += TICK_MS;
        }
      }
      evaluate();
    }, TICK_MS);
    window.addEventListener('scroll', onScroll, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('scroll', onScroll);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [evaluate]);

  return shown;
}

export type FeedbackPromptState = 'initial' | FeedbackThumb;

interface FeedbackPromptProps {
  state: FeedbackPromptState;
  onThumb: (thumb: FeedbackThumb) => void;
  onDismiss: () => void;
  onGiveFeedback: () => void;
  /** Fallback focus target when nothing outside the prompt was focused before it. */
  returnFocusRef?: RefObject<HTMLElement | null>;
}

const COPY: Record<FeedbackPromptState, string> = {
  initial: 'Enjoying Doclume?',
  up: 'Glad it helps — tell us on GitHub Discussions.',
  down: 'Sorry to hear that — tell us what could be better.',
};

function PromptIcon({ path }: { path: string }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}

const THUMB_UP =
  'M7 10v12M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z';
const THUMB_DOWN =
  'M17 14V2M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z';
const CLOSE = 'M6 6 18 18 M18 6 6 18';

/**
 * The one-time "Enjoying Doclume?" invitation. Presentational only: hosts own
 * trigger timing, persistence, recording, and opening GitHub. Never autofocuses;
 * dismissal returns focus to whatever had it before the prompt was entered.
 */
export function FeedbackPrompt({ state, onThumb, onDismiss, onGiveFeedback, returnFocusRef }: FeedbackPromptProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const priorFocusRef = useRef<Element | null>(null);
  const giveRef = useRef<HTMLButtonElement>(null);
  const prevStateRef = useRef(state);

  /* Thumb press unmounts the focused button; move focus to its successor control. */
  useEffect(() => {
    if (prevStateRef.current === 'initial' && state !== 'initial') {
      giveRef.current?.focus({ preventScroll: true });
    }
    prevStateRef.current = state;
  }, [state]);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent): void => {
      const target = event.target as Node | null;
      if (target && rootRef.current && !rootRef.current.contains(target)) {
        priorFocusRef.current = target as Element;
      }
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);

  const restoreFocus = useCallback((): void => {
    const prior = priorFocusRef.current;
    const target =
      prior instanceof HTMLElement && document.contains(prior) ? prior : returnFocusRef?.current;
    try {
      target?.focus({ preventScroll: true });
    } catch {
      target?.focus();
    }
  }, [returnFocusRef]);

  const dismiss = useCallback((): void => {
    restoreFocus();
    onDismiss();
  }, [restoreFocus, onDismiss]);

  return (
    <div
      ref={rootRef}
      className="feedback-prompt"
      role="region"
      aria-label="Feedback"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          dismiss();
        }
      }}
    >
      <span className="feedback-prompt__text" aria-live="polite">{COPY[state]}</span>
      {state === 'initial' ? (
        <span className="feedback-prompt__actions">
          <button
            type="button"
            aria-label="Enjoying Doclume"
            title="Enjoying Doclume"
            onClick={() => onThumb('up')}
          >
            <PromptIcon path={THUMB_UP} />
          </button>
          <button
            type="button"
            aria-label="Not enjoying Doclume"
            title="Not enjoying Doclume"
            onClick={() => onThumb('down')}
          >
            <PromptIcon path={THUMB_DOWN} />
          </button>
        </span>
      ) : (
        <button
          type="button"
          ref={giveRef}
          className="feedback-prompt__give"
          onClick={() => { restoreFocus(); onGiveFeedback(); }}
        >
          Give feedback →
        </button>
      )}
      <button
        type="button"
        className="feedback-prompt__close"
        aria-label="Dismiss feedback prompt"
        title="Dismiss feedback prompt"
        onClick={dismiss}
      >
        <PromptIcon path={CLOSE} />
      </button>
    </div>
  );
}
