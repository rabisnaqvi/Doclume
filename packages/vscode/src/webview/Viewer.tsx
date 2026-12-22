import React, { useState, useEffect, useLayoutEffect, useReducer, useRef, useCallback } from 'react';
import {
  THEMES,
  renderDocument,
  destroyMediaViewer,
  type DocumentKind,
  type FeedbackState,
  type FeedbackThumb,
  type ThemeId,
  type WebviewMessage,
  type HostMessage,
} from '@doclume/core';
import { FeedbackPrompt, useFeedbackTrigger, useFind, useTodayKey } from '@doclume/core/react';
import { FindBar } from './FindBar.js';
import '@doclume/core/css/themes.css';
import '@doclume/core/css/markdown.css';
import './fonts.css';

const vscode = typeof acquireVsCodeApi !== 'undefined' ? acquireVsCodeApi() : null;

declare function acquireVsCodeApi(): { postMessage(msg: unknown): void };

declare global {
  interface Window {
    __DOCLUME_INIT__?: {
      markdown: string;
      kind?: DocumentKind;
      theme: ThemeId;
      feedbackState?: FeedbackState;
      usageOptedOut?: boolean;
    };
  }
}

function readInit() {
  return typeof window !== 'undefined' ? window.__DOCLUME_INIT__ : undefined;
}

export function Viewer() {
  const init = readInit();

  const [markdown, setMarkdown] = useState(init?.markdown ?? '');
  const [kind, setKind] = useState<DocumentKind>(init?.kind ?? 'markdown');
  const [theme, setTheme] = useState<ThemeId>(init?.theme ?? 'manual');
  const contentRef = useRef<HTMLElement>(null);
  const [renderVersion, bumpRenderVersion] = useReducer((v: number) => v + 1, 0);
  const [findOpen, setFindOpen] = useState(false);
  const [words, setWords] = useState(0);
  const [feedbackAnswer, setFeedbackAnswer] = useState<FeedbackThumb | null>(null);
  const [feedbackSettled, setFeedbackSettled] = useState<FeedbackState | null>(init?.feedbackState ?? null);
  const [usageOptedOut, setUsageOptedOut] = useState(init?.usageOptedOut ?? false);
  const [focusNonce, bumpFocusNonce] = useReducer((v: number) => v + 1, 0);

  // Highlights and hit counting only run while the bar is open; the query survives closing.
  const find = useFind({
    rootRef: contentRef,
    contentKey: renderVersion,
    enabled: findOpen,
    topInset: 110,
    bottomInset: 40,
  });
  const { setQuery } = find;
  // `find` is a new object each render; the keydown listener reads it through a ref instead of re-subscribing.
  const findRef = useRef(find);
  findRef.current = find;

  const openFind = useCallback(() => {
    const selected = window.getSelection()?.toString().trim() ?? '';
    // Like VS Code's own find widget: seed from a short, single-line selection.
    if (selected && selected.length <= 200 && !/\n/.test(selected)) setQuery(selected);
    setFindOpen(true);
    bumpFocusNonce();
  }, [setQuery]);

  const openFindRef = useRef(openFind);
  openFindRef.current = openFind;

  const closeFind = useCallback(() => {
    setFindOpen(false);
    (document.activeElement as HTMLElement | null)?.blur();
  }, []);

  const feedbackShown = useFeedbackTrigger({
    articleRef: contentRef,
    words,
    enabled: !feedbackSettled && Boolean(markdown),
  });
  useEffect(() => {
    if (feedbackShown && !feedbackSettled) {
      const msg: HostMessage = { type: 'feedback-shown' };
      vscode?.postMessage(msg);
    }
  }, [feedbackShown, feedbackSettled]);

  const onFeedbackThumb = (thumb: FeedbackThumb) => {
    const msg: HostMessage = { type: 'feedback-settled', state: thumb };
    vscode?.postMessage(msg);
    setFeedbackSettled(thumb);
    setFeedbackAnswer(thumb);
  };
  const onFeedbackDismiss = () => {
    if (feedbackAnswer) {
      setFeedbackAnswer(null);
      return;
    }
    const msg: HostMessage = { type: 'feedback-settled', state: 'dismissed' };
    vscode?.postMessage(msg);
    setFeedbackSettled('dismissed');
  };
  const onFeedbackGive = () => {
    if (!feedbackAnswer) return;
    const msg: HostMessage = { type: 'feedback-open', thumb: feedbackAnswer };
    vscode?.postMessage(msg);
    setFeedbackAnswer(null);
  };
  const feedbackPromptVisible = feedbackAnswer !== null || (!feedbackSettled && feedbackShown);

  // Repeat-usage qualifying read: 30s visible on a ≥300-word doc, re-armed daily.
  // The extension host owns counting, storage, opt-out and posting.
  const todayKey = useTodayKey();
  const usageShown = useFeedbackTrigger({
    articleRef: contentRef,
    words,
    enabled: Boolean(markdown) && !usageOptedOut,
    resetKey: `${todayKey}|${usageOptedOut}`,
    dwellMinProgress: 0,
    scrollPath: false,
  });
  useEffect(() => {
    if (!usageShown) return;
    const msg: HostMessage = { type: 'usage-qualifying' };
    vscode?.postMessage(msg);
  }, [usageShown]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const find = findRef.current;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        openFind();
      } else if (e.key === 'F3' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        // F3 / Shift+F3 reuse the last query, reopening the bar if needed.
        e.preventDefault();
        if (!find.query.trim()) { openFind(); return; }
        const dir = e.shiftKey ? 'prev' : 'next';
        if (findOpen && find.settled) {
          if (dir === 'prev') find.prev(); else find.next();
        } else {
          find.stepWhenSettled(dir);
          setFindOpen(true);
        }
      } else if (e.key === 'Escape' && findOpen) {
        closeFind();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [findOpen, openFind, closeFind]);

  useEffect(() => {
    // Apply initial theme to <html> (extension also sets data-theme on the element,
    // but doing it here avoids a flash if init data is present).
    if (init?.theme) document.documentElement.dataset.theme = init.theme;

    const handler = (event: MessageEvent<WebviewMessage>) => {
      const msg = event.data;
      if (msg.type === 'update') {
        setMarkdown(msg.markdown);
        setKind(msg.kind ?? 'markdown');
      } else if (msg.type === 'theme') {
        document.documentElement.dataset.theme = msg.id;
        setTheme(msg.id);
      } else if (msg.type === 'find') {
        openFindRef.current();
      } else if (msg.type === 'usage-setting') {
        setUsageOptedOut(msg.optedOut);
      }
    };

    window.addEventListener('message', handler);

    const ready: HostMessage = { type: 'ready' };
    vscode?.postMessage(ready);

    return () => window.removeEventListener('message', handler);
  }, []);

  useLayoutEffect(() => {
    if (!contentRef.current || !markdown) return;
    const themeObj = THEMES.find((t) => t.id === theme) ?? THEMES[0]!;
    const ac = new AbortController();
    const container = contentRef.current;

    setWords(0);
    void renderDocument(container, markdown, themeObj, ac.signal, { kind }).then((result) => {
      if (result && !ac.signal.aborted) setWords(result.stats.words);
    }).catch((err) => {
      if (ac.signal.aborted) return;
      setWords(0);
      console.error('Doclume: renderDocument failed', err);
      container.innerHTML = '<p><strong>Render failed.</strong> Open Developer Tools console for details.</p>';
    }).finally(() => {
      if (!ac.signal.aborted) bumpRenderVersion();
    });

    return () => {
      ac.abort();
      destroyMediaViewer(container);
    };
  }, [markdown, kind, theme]);

  if (!markdown) {
    return (
      <div className="vsc-empty">
        <p>Open a <code>.md</code>, <code>.prompt</code>, <code>.instructions</code>, <code>.chatagent</code>, <code>.skill</code>, or Nunjucks / Jinja / Liquid template (<code>.njk</code>, <code>.j2</code>, <code>.liquid</code>, …) file and click <strong>Open in Doclume</strong> to preview it here.</p>
      </div>
    );
  }

  return (
    <div className={`vsc-viewer${feedbackPromptVisible ? ' vsc-viewer--padded' : ''}`}>
      {findOpen && <FindBar find={find} onClose={closeFind} focusNonce={focusNonce} />}
      <article
        ref={contentRef}
        className="markdown"
        tabIndex={-1}
      />
      {feedbackPromptVisible && (
        <FeedbackPrompt
          state={feedbackAnswer ?? 'initial'}
          onThumb={onFeedbackThumb}
          onDismiss={onFeedbackDismiss}
          onGiveFeedback={onFeedbackGive}
          returnFocusRef={contentRef}
        />
      )}
    </div>
  );
}
