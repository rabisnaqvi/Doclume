/**
 * React binding for the find engine. Import from `@doclume/core/react`.
 *
 * Owns query / toggle / index state, debounced searching, highlight painting,
 * scroll-to-hit and mermaid re-resolution. Each app only supplies the find-bar UI.
 */
import { useCallback, useEffect, useReducer, useRef, useState, type RefObject } from 'react';
import { MEDIA_RESTORED_EVENT } from './media-viewer.js';
import { localDayKey } from './usage.js';
import { MERMAID_RENDERED_EVENT } from './mermaid.js';
import {
  DEFAULT_FIND_OPTIONS,
  EMPTY_FIND_RESULT,
  clearHighlights,
  computeTicks,
  describeFind,
  findMatches,
  openDetailsFor,
  paintHighlights,
  regexIsSlow,
  scrollRangeIntoView,
  SLOW_PATTERN_ERROR,
  type FindOptions,
  type FindResult,
  type FindTick,
} from './search.js';

export { FindControls, FIND_TOGGLES, findToggleForKey } from './find-controls.js';
export { ClearSearchButton } from './clear-search-button.js';
export { FeedbackPrompt, useFeedbackTrigger, type FeedbackPromptState } from './feedback-prompt.js';
export {
  FEEDBACK_COMPOSER_BASE,
  FEEDBACK_ENDPOINT,
  FEEDBACK_ENDPOINT_WEB,
  feedbackComposerUrl,
} from './feedback.js';

/**
 * Current local calendar day (`YYYY-MM-DD`), re-checked on an interval and
 * when the tab becomes visible again. Feed it into a trigger `resetKey` so a
 * long-lived tab/panel can qualify again on a new day.
 */
export function useTodayKey(): string {
  const [todayKey, setTodayKey] = useState(() => localDayKey());
  useEffect(() => {
    const tick = (): void =>
      setTodayKey((current) => {
        const next = localDayKey();
        return next === current ? current : next;
      });
    const timer = window.setInterval(tick, 30_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return todayKey;
}

const DEBOUNCE_MS = 150;

export interface UseFindOptions {
  /** Element whose rendered content is searched (the `.markdown` article). */
  rootRef: RefObject<Element | null>;
  /** Change this when the rendered DOM is replaced; the search re-runs and keeps its position. */
  contentKey?: unknown;
  /** When false, highlights are cleared and nothing is searched, but the query is kept. */
  enabled?: boolean;
  /** Pixels covered by sticky chrome at the top / bottom when scrolling a hit into view. */
  topInset?: number;
  bottomInset?: number;
  /** Compute scrollbar tick positions. */
  ticks?: boolean;
}

export interface FindApi {
  query: string;
  setQuery: (query: string) => void;
  options: FindOptions;
  toggle: (key: keyof FindOptions) => void;
  count: number;
  /** Active hit, 0-based; -1 when there are no hits. */
  index: number;
  error: string | null;
  /** "3 of 12", "No results", "Invalid pattern"; "" while empty or until the current query has been searched. */
  status: string;
  /** The current query / toggles have been searched (the debounce has elapsed). */
  settled: boolean;
  ticks: FindTick[];
  next: () => void;
  prev: () => void;
  /**
   * Step to the next / previous hit as soon as the pending search has run (e.g. F3 while the bar was closed).
   * Applied inside the search itself, so it cannot be lost to a debounced re-run.
   */
  stepWhenSettled: (direction: 'next' | 'prev') => void;
  /** Clears the query; toggles are kept. */
  clear: () => void;
}

/** Index of the first new hit at or after `anchor`, or a clamped previous index if the anchor is gone. */
function recoverIndex(anchor: Range | null, root: Element, ranges: Range[], previous: number): number {
  const clamped = Math.min(Math.max(previous, 0), ranges.length - 1);
  if (!anchor) return clamped;
  const container = anchor.startContainer;
  if (container === root || !root.contains(container)) return clamped;
  for (let i = 0; i < ranges.length; i++) {
    if (anchor.compareBoundaryPoints(Range.START_TO_START, ranges[i]!) <= 0) return i;
  }
  return ranges.length - 1;
}

export function useFind({
  rootRef,
  contentKey,
  enabled = true,
  topInset,
  bottomInset,
  ticks: wantTicks = false,
}: UseFindOptions): FindApi {
  const [query, setQuery] = useState('');
  const [options, setOptions] = useState<FindOptions>(DEFAULT_FIND_OPTIONS);
  const [result, setResult] = useState<FindResult>(EMPTY_FIND_RESULT);
  const [index, setIndex] = useState(-1);
  const [ticks, setTicks] = useState<FindTick[]>([]);
  const [searchedKey, setSearchedKey] = useState('');
  const [rerun, bumpRerun] = useReducer((n: number) => n + 1, 0);
  const [stepNonce, bumpStep] = useReducer((n: number) => n + 1, 0);

  const resultRef = useRef(result);
  resultRef.current = result;
  const indexRef = useRef(index);
  indexRef.current = index;
  const anchorRef = useRef<Range | null>(null);
  /** Query + toggles of the last completed search; a re-run under the same value keeps its place. */
  const lastSearchKeyRef = useRef('');
  const scrollRef = useRef(true);
  const openedRef = useRef<HTMLDetailsElement[]>([]);
  const pendingStepRef = useRef<'next' | 'prev' | null>(null);

  const restoreDetails = useCallback(() => {
    for (const details of openedRef.current) details.open = false;
    openedRef.current = [];
  }, []);

  /* Search: query / toggles / enabled / content changes. */
  useEffect(() => {
    const key = JSON.stringify([query, options, enabled]);
    const searchKey = JSON.stringify([query, options]);
    const hasQuery = query.trim().length > 0;
    let cancelled = false;

    const commit = (next: FindResult): void => {
      if (cancelled) return;
      const root = rootRef.current;
      // Compared against the last *completed* search, so a re-run inside the debounce window of a new query
      // (a mermaid render, a content change) still counts as a new search.
      const preserve = lastSearchKeyRef.current === searchKey;
      lastSearchKeyRef.current = searchKey;
      setSearchedKey(key);

      let nextIndex = -1;
      if (root && next.ranges.length) {
        nextIndex = preserve
          ? recoverIndex(anchorRef.current, root, next.ranges, indexRef.current)
          : 0;
      }
      const step = pendingStepRef.current;
      pendingStepRef.current = null;
      if (step && next.ranges.length) {
        const n = next.ranges.length;
        nextIndex = step === 'next' ? (nextIndex + 1) % n : (nextIndex - 1 + n) % n;
        scrollRef.current = true;
      }
      // New searches always reveal the first hit; re-runs only follow an active hit that moved.
      scrollRef.current = scrollRef.current || !preserve;
      setResult(next);
      setIndex(nextIndex);
    };

    const root = rootRef.current;
    if (!root || !enabled || !hasQuery) {
      // Closing the bar keeps the anchor and last search so F3 continues from the same hit; clearing the query forgets them.
      pendingStepRef.current = null;
      if (!hasQuery) {
        anchorRef.current = null;
        lastSearchKeyRef.current = '';
      }
      setSearchedKey(key);
      setResult(EMPTY_FIND_RESULT);
      setIndex(-1);
      return;
    }

    const run = (): void => {
      if (!options.regex) return commit(findMatches(root, query, options));
      void regexIsSlow(root, query, options).then((slow) =>
        commit(slow ? { ranges: [], truncated: false, error: SLOW_PATTERN_ERROR } : findMatches(root, query, options)),
      );
    };
    // Typing is debounced; a re-run under the search that already completed (content or diagram re-render)
    // is not, so highlights don't blink while the old ranges are collapsed.
    const handle = window.setTimeout(run, lastSearchKeyRef.current === searchKey ? 0 : DEBOUNCE_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(handle);
    };
  }, [query, options, enabled, contentKey, rerun, rootRef]);

  /* Re-resolve hits when Mermaid replaces its source or the viewer restores a moved node. */
  useEffect(() => {
    if (!enabled) return;
    const onContentChanged = (event: Event): void => {
      const root = rootRef.current;
      const node = event.target as Node | null;
      if (!root || !node || !root.contains(node)) return;
      const anchor = anchorRef.current;
      if (event.type === MEDIA_RESTORED_EVENT) {
        // Moving the node collapsed any range inside it to its parent. Recover that match by index.
        if (anchor?.startContainer.contains(node)) anchorRef.current = null;
      } else if (anchor && node.contains(anchor.startContainer)) {
        // Keep the active diagram hit in view once its rendered layout settles.
        scrollRef.current = true;
      }
      bumpRerun();
    };
    document.addEventListener(MERMAID_RENDERED_EVENT, onContentChanged);
    document.addEventListener(MEDIA_RESTORED_EVENT, onContentChanged);
    return () => {
      document.removeEventListener(MERMAID_RENDERED_EVENT, onContentChanged);
      document.removeEventListener(MEDIA_RESTORED_EVENT, onContentChanged);
    };
  }, [enabled, rootRef, bumpRerun]);

  /* Paint highlights, reveal the active hit, update ticks. */
  useEffect(() => {
    const ranges = result.ranges;
    if (!enabled || !ranges.length) {
      clearHighlights();
      restoreDetails();
      setTicks((prev) => (prev.length ? [] : prev));
      return;
    }
    paintHighlights(ranges, index);
    const active = ranges[index];
    if (active) {
      const anchor = active.cloneRange();
      anchor.collapse(true);
      anchorRef.current = anchor;
      openedRef.current.push(...openDetailsFor(active));
      if (scrollRef.current) scrollRangeIntoView(active, { topInset, bottomInset });
    }
    scrollRef.current = false;
    if (wantTicks) setTicks(computeTicks(ranges, index, ranges[0]!.startContainer.ownerDocument!));
  }, [result, index, stepNonce, enabled, wantTicks, topInset, bottomInset, restoreDetails]);

  useEffect(() => () => {
    clearHighlights();
    restoreDetails();
  }, [restoreDetails]);

  const next = useCallback(() => {
    const n = resultRef.current.ranges.length;
    if (!n) return;
    scrollRef.current = true;
    setIndex((i) => (i + 1) % n);
    bumpStep(); // re-run the paint effect even when the index does not change (a single hit)
  }, []);

  const prev = useCallback(() => {
    const n = resultRef.current.ranges.length;
    if (!n) return;
    scrollRef.current = true;
    setIndex((i) => (i - 1 + n) % n);
    bumpStep();
  }, []);

  const stepWhenSettled = useCallback((direction: 'next' | 'prev') => {
    pendingStepRef.current = direction;
  }, []);

  const toggle = useCallback((key: keyof FindOptions) => {
    setOptions((o) => ({ ...o, [key]: !o[key] }));
  }, []);

  const clear = useCallback(() => setQuery(''), []);

  const settled = searchedKey === JSON.stringify([query, options, enabled]);

  return {
    query,
    setQuery,
    options,
    toggle,
    count: result.ranges.length,
    index,
    error: result.error,
    status: settled ? describeFind(query, result, index) : '',
    settled,
    ticks,
    next,
    prev,
    stepWhenSettled,
    clear,
  };
}
