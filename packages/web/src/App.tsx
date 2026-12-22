import React, { useState, useEffect, useRef, useCallback, useMemo, useLayoutEffect, useReducer } from 'react';
import {
  THEMES,
  SUPPORTED_EXTENSIONS,
  USAGE_ENDPOINT_WEB,
  USAGE_SCHEMA_VERSION,
  detectDocumentKind,
  emptyUsageState,
  localDayKey,
  markUsageReported,
  optOutUsageState,
  parseUsageState,
  recordUsageDay,
  renderDocument,
  destroyMediaViewer,
  type Theme,
  type ThemeId,
  type DocState,
  type Prefs,
  type DocumentRenderResult,
  type FeedbackState,
  type FeedbackThumb,
  type UsageState,
} from '@doclume/core';
import {
  FeedbackPrompt,
  FindControls,
  FEEDBACK_COMPOSER_BASE,
  FEEDBACK_ENDPOINT_WEB,
  feedbackComposerUrl,
  useFeedbackTrigger,
  useFind,
  useTodayKey,
  type FindApi,
} from '@doclume/core/react';
import '@doclume/core/css/themes.css';
import '@doclume/core/css/markdown.css';
import { PageMetadata } from './page-metadata.js';
import { GITHUB, PROFILE } from './project-links.js';
import { useReadingSession } from './use-reading-session.js';
import { BrandKit } from './components/brand-kit.js';
import { DocumentShell } from './components/DocumentShell.js';
import { LandingPage } from './components/landing-page.js';
import { PrivacyDialog } from './components/privacy-dialog.js';
import { Icon } from './components/Icon.js';
import { ReaderPane } from './components/ReaderPane.js';
import { DEFAULT_SAMPLE } from './components/sample-previews.js';
import { Sidebar, SidebarRail } from './components/Sidebar.js';
import engrossed from '../../../assets/brand/morris/engrossed.png';

const PREFS_KEY = 'doclume-prefs-v1';
const FILE_EXTENSIONS = [...SUPPORTED_EXTENSIONS, '.txt'];
const FILE_ACCEPT = [...FILE_EXTENSIONS, 'text/markdown', 'text/plain'].join(',');
const SHORTCUTS = /Mac|iPhone|iPad/.test(navigator.platform)
  ? { open: '⌘O', find: '⌘F', focus: '⌘⇧F', render: '⌘↵' }
  : { open: 'Ctrl+O', find: 'Ctrl+F', focus: 'Ctrl+Shift+F', render: 'Ctrl+Enter' };

/* ---------- Persistence ---------- */

function loadPrefs(): Prefs | null {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as Prefs) : null;
  } catch (_) { return null; }
}

function savePrefs(prefs: Prefs): void {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
}

/** First visit / no saved theme: follow browser light (library) vs dark (lamplight). */
function preferredThemeFromBrowserScheme(): ThemeId {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 'library';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'lamplight' : 'library';
}

function readStoredTheme(): ThemeId | null {
  try {
    const prefs = loadPrefs();
    if (!prefs?.theme) return null;
    const migrate: Record<string, ThemeId> = { paper: 'library', ivory: 'manual', dusk: 'lamplight', carbon: 'console' };
    const mapped = migrate[prefs.theme] ?? prefs.theme;
    const valid = THEMES.find((t) => t.id === mapped);
    return valid ? (mapped as ThemeId) : null;
  } catch (_) {
    return null;
  }
}

/* ---------- Theme switcher ---------- */

function ThemeSwitcher({ theme, onChange, onTour }: {
  theme: ThemeId;
  onChange: (id: ThemeId) => void;
  onTour?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const selected = useRef<HTMLButtonElement>(null);
  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  const groups = useMemo(() => {
    const m = new Map<string, Theme[]>();
    THEMES.forEach((t) => {
      if (!m.has(t.use)) m.set(t.use, []);
      m.get(t.use)!.push(t);
    });
    return Array.from(m.entries());
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    selected.current?.focus();
    const onOutside = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [open]);

  function closeMenu() {
    setOpen(false);
    trigger.current?.focus();
  }

  function navigateMenu(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.preventDefault();
      closeMenu();
      return;
    }
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"], [role="menuitem"]'));
    const index = items.findIndex((item) => item === e.target);
    const count = items.length;
    let next;
    switch (e.key) {
      case 'ArrowDown': next = (index + 1) % count; break;
      case 'ArrowUp': next = (index + count - 1) % count; break;
      case 'Home': next = 0; break;
      case 'End': next = count - 1; break;
      default: return;
    }
    e.preventDefault();
    items[next]?.focus();
  }

  return (
    <div className="theme-switch" ref={ref} onBlur={(e) => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }}>
      <button
        ref={trigger}
        className="btn"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setOpen(true);
          }
        }}
        aria-label={`Change theme, ${current.name}`}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Change theme"
      >
        <span
          aria-hidden="true"
          data-letter={current.letter}
          className="theme-swatch"
          style={{ width: 18, height: 18, borderRadius: 6, background: current.swatchBg, color: current.swatchFg, fontSize: 9, fontWeight: 600 }}
        />
        <span className="theme-switch__label">{current.name}</span>
      </button>
      {open && (
        <div className="theme-menu" role="menu" aria-label="Theme" onKeyDown={navigateMenu}>
          {groups.map(([groupName, list], gi) => (
            <React.Fragment key={groupName}>
              <div className="theme-menu__group" aria-hidden="true">{groupName}</div>
              {list.map((t) => (
                <button
                  key={t.id}
                  role="menuitemradio"
                  ref={t.id === theme ? selected : undefined}
                  aria-checked={t.id === theme}
                  tabIndex={-1}
                  className="theme-option"
                  onClick={() => { onChange(t.id); closeMenu(); }}
                >
                  <span
                    aria-hidden="true"
                    data-letter={t.letter}
                    className="theme-swatch"
                    style={{ background: t.swatchBg, color: t.swatchFg, fontFamily: t.fontPreview, boxShadow: `inset 0 0 0 2px ${t.swatchAccent}33` }}
                  />
                  <span className="theme-option__meta">
                    <span className="theme-option__name">{t.name}</span>
                    <span className="theme-option__desc">{t.description}</span>
                  </span>
                  <span className="theme-option__check">
                    <Icon name="check" size={14} />
                  </span>
                </button>
              ))}
              {gi < groups.length - 1 && <div className="theme-menu__divider" />}
            </React.Fragment>
          ))}
          {onTour && (
            <button role="menuitem" className="theme-option" tabIndex={-1} onClick={() => { closeMenu(); onTour(); }}>
              <Icon name="book" /> Reader tour
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Viewport matches `query` (syncs on resize). */
function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia(query).matches : false
  );
  useLayoutEffect(() => {
    const media = window.matchMedia(query);
    const handler = () => setMatches(media.matches);
    handler();
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, [query]);
  return matches;
}

const MOBILE_SEARCH_MQ = '(max-width: 880px)';
/** Same breakpoint as `.sidebar { position: static }` in app.css */
const STACKED_TOC_MQ = '(max-width: 820px)';

function readInitialSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  const prefs = loadPrefs();
  const stacked = window.matchMedia(STACKED_TOC_MQ).matches;
  if (typeof prefs?.sidebarCollapsed === 'boolean') return prefs.sidebarCollapsed;
  return stacked;
}

/* ---------- Topbar ---------- */

interface TopbarProps {
  hasDocument: boolean;
  theme: ThemeId;
  onTour: () => void;
  onTheme: (id: ThemeId) => void;
  onOpen: () => void;
  onPaste: () => void;
  find: FindApi;
  hasInitialQuery: boolean;
  onFocus: () => void;
  focusButton: React.Ref<HTMLButtonElement>;
  onHome: () => void;
}

function Topbar({
  hasDocument, theme, onTheme, onTour, onOpen, onPaste,
  find, hasInitialQuery, onFocus, focusButton, onHome,
}: TopbarProps) {
  const searchRef = useRef<HTMLInputElement>(null);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  function closeSearch() {
    setMobileSearch('closed');
    requestAnimationFrame(() => searchTrigger.current?.focus());
  }

  const narrowSearchUi = useMediaQuery(MOBILE_SEARCH_MQ);
  const [mobileSearch, setMobileSearch] = useState<'closed' | 'preview' | 'editing'>('closed');
  const searchPanelOpen = !narrowSearchUi || mobileSearch !== 'closed';

  useEffect(() => {
    if (narrowSearchUi) setMobileSearch(hasInitialQuery ? 'preview' : 'closed');
  }, [narrowSearchUi, hasInitialQuery]);

  useEffect(() => {
    if (!hasDocument || !narrowSearchUi || mobileSearch !== 'editing') return;
    const t = window.setTimeout(() => searchRef.current?.focus(), 0);
    return () => clearTimeout(t);
  }, [hasDocument, narrowSearchUi, mobileSearch]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!hasDocument) return;
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'f') {
        // First press focuses the in-app search; pressing again while it is focused falls through to the browser's find.
        if (document.activeElement === searchRef.current) return;
        e.preventDefault();
        setMobileSearch('editing');
        window.setTimeout(() => {
          searchRef.current?.focus();
          searchRef.current?.select();
        }, 0);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [hasDocument]);

  return (
    <header className={`topbar${narrowSearchUi && !searchPanelOpen ? ' topbar--search-collapsed' : ''}`}>
      <div className="topbar__left">
        <button type="button" className="brand brand--button" onClick={onHome} title="Back to start" aria-label="Doclume, back to start">
          <span className="brand__mark" aria-hidden="true" />
          <span className="brand__title">Doclume</span>
        </button>
        <a
          href={GITHUB}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn--ghost btn--github"
          title="Star on GitHub"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className="btn__icon" style={{ stroke: 'none' }}>
            <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0 1 12 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10Z" />
          </svg>
          <span>Star</span>
        </a>
      </div>

      {hasDocument && searchPanelOpen && (
        <div className="topbar__center">
          <div className="search" role="search">
            <FindControls
              find={find}
              inputRef={searchRef}
              label="Find in document"
              onClose={narrowSearchUi ? closeSearch : undefined}
            />
          </div>
        </div>
      )}

      <div className="topbar__right">
        <div className="topbar__actions-scroll">
          {hasDocument && narrowSearchUi && !searchPanelOpen && (
            <button
              type="button"
              ref={searchTrigger}
              className="btn btn--ghost btn--search-toggle"
              onClick={() => setMobileSearch('editing')}
              aria-label="Find in document"
              title={`Find in document (${SHORTCUTS.find})`}
            >
              <Icon name="search" size={14} />
            </button>
          )}
          <button className="btn btn--ghost btn--collapsible" onClick={onOpen} aria-label="Open a document" title={`Open a document (${SHORTCUTS.open})`}>
            <Icon name="file" size={14} /> <span className="btn--collapsible-label">Open</span>
          </button>
          <button className="btn btn--ghost btn--collapsible" onClick={onPaste} aria-label="Paste Markdown" title="Paste Markdown">
            <Icon name="paste" size={14} /> <span className="btn--collapsible-label">Paste</span>
          </button>
        </div>
        <ThemeSwitcher theme={theme} onChange={onTheme} onTour={hasDocument ? onTour : undefined} />
        <button ref={focusButton} className="btn btn--focus btn--focus-toggle" onClick={onFocus} aria-label="Focus mode" title={`Focus mode (${SHORTCUTS.focus})`}>
          <Icon name="focus" size={14} /> <span className="btn--focus-text">Focus</span>
        </button>
      </div>
    </header>
  );
}

/* ---------- Empty state ---------- */

interface EmptyStateProps {
  onOpen: () => void;
  onPaste: () => void;
  onSample: () => void;
}

function EmptyState({ onOpen, onPaste, onSample }: EmptyStateProps) {
  return (
    <main className="empty">
      <div className="empty__card">
        <img src={engrossed} className="empty__mark" alt="Morris the moth engrossed in a book" />
        <h1 className="empty__title">What are we reading?</h1>
        <p className="empty__sub">
          Drop a file here or paste Markdown. We’ll keep your place in this browser.
        </p>
        <div className="empty__actions">
          <button className="btn btn--primary" onClick={onOpen}>
            <Icon name="file" size={14} /> Open a document
          </button>
          <button className="btn" onClick={onPaste}>
            <Icon name="paste" size={14} /> Paste Markdown
          </button>
          <button className="btn btn--ghost" onClick={onSample}>
            <Icon name="book" size={14} /> Try a sample
          </button>
        </div>
        <details>
          <summary>Supported file formats</summary>
          Markdown, plain text, prompt files and Nunjucks, Jinja or Liquid templates
          {' '}({FILE_EXTENSIONS.join(', ')}).
        </details>
        <p className="empty__hint">
          <kbd>{SHORTCUTS.open}</kbd> open · <kbd>{SHORTCUTS.find}</kbd> find · <kbd>{SHORTCUTS.focus}</kbd> focus
        </p>
        <a
          href={GITHUB}
          target="_blank"
          rel="noopener noreferrer"
          className="empty__github"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ stroke: 'none', flexShrink: 0 }}>
            <path d="M12 2C6.477 2 2 6.477 2 12c0 4.42 2.865 8.17 6.839 9.49.5.092.682-.217.682-.482 0-.237-.008-.866-.013-1.7-2.782.603-3.369-1.34-3.369-1.34-.454-1.156-1.11-1.463-1.11-1.463-.908-.62.069-.608.069-.608 1.003.07 1.531 1.03 1.531 1.03.892 1.529 2.341 1.087 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.11-4.555-4.943 0-1.091.39-1.984 1.029-2.683-.103-.253-.446-1.27.098-2.647 0 0 .84-.269 2.75 1.025A9.578 9.578 0 0 1 12 6.836c.85.004 1.705.114 2.504.336 1.909-1.294 2.747-1.025 2.747-1.025.546 1.377.202 2.394.1 2.647.64.699 1.028 1.592 1.028 2.683 0 3.842-2.339 4.687-4.566 4.935.359.309.678.919.678 1.852 0 1.336-.012 2.415-.012 2.743 0 .267.18.578.688.48C19.138 20.167 22 16.418 22 12c0-5.523-4.477-10-10-10Z" />
          </svg>
          Star on GitHub
        </a>
      </div>
    </main>
  );
}

function RenderErrorState({
  error,
  onRetry,
  onOpen,
  onPaste,
}: {
  error: string | null;
  onRetry: () => void;
  onOpen: () => void;
  onPaste: () => void;
}) {
  return (
    <div className="workspace-error" role="alert" aria-live="polite">
      <h1 className="workspace-error__title">We couldn’t open this document.</h1>
      <p className="workspace-error__text">
        {error || 'Try again or open another document.'}
      </p>
      <div className="workspace-error__actions">
        <button type="button" className="btn btn--primary workspace-error__retry" onClick={onRetry}>
          Try again
        </button>
        <button type="button" className="btn" onClick={onOpen}>
          Open a document
        </button>
        <button type="button" className="btn btn--ghost" onClick={onPaste}>
          Paste Markdown
        </button>
      </div>
    </div>
  );
}

/* ---------- Paste modal ---------- */

function PasteModal({ open, onClose, onRender }: { open: boolean; onClose: () => void; onRender: (text: string) => void }) {
  const [text, setText] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    if (open) {
      dialog.current?.showModal();
      ref.current?.focus();
    } else if (dialog.current?.open) {
      dialog.current.close();
    }
  }, [open]);

  function submit() {
    if (!text.trim()) return;
    onRender(text);
    setText('');
  }

  return (
    <dialog
      ref={dialog}
      className="modal-backdrop"
      aria-labelledby="paste-title"
      onCancel={onClose}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault();
          submit();
        }
      }}
    >
      <div className="modal">
        <div className="modal__head">
          <h2 className="modal__title" id="paste-title">Paste Markdown</h2>
          <button className="btn btn--ghost" onClick={onClose} aria-label="Close">
            <Icon name="close" size={14} />
          </button>
        </div>
        <div className="modal__body">
          <textarea
            ref={ref}
            aria-label="Markdown"
            className="modal__textarea"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste your Markdown here…"
            spellCheck={false}
          />
        </div>
        <div className="modal__foot">
          <span className="modal__foot-hint"><kbd>{SHORTCUTS.render}</kbd> to open</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn" onClick={() => { setText(''); onClose(); }}>Cancel</button>
            <button className="btn btn--primary" onClick={submit} disabled={!text.trim()}>
              Open in reader
            </button>
          </div>
        </div>
      </div>
    </dialog>
  );
}

/* ---------- App ---------- */

const TOUR_KEY = 'doclume-tour-seen';
const TOUR_STEPS = {
  theme: '1 of 3 · Choose a theme from the Aa menu. Try Lamplight after dark.',
  find: '2 of 3 · Find a word on this page with the search field or magnifying glass.',
  focus: '3 of 3 · Focus hides the controls. Try it now, then use Exit focus to bring them back.',
};

type TourState = 'invite' | 'off' | keyof typeof TOUR_STEPS;

function initialTour(): TourState {
  try { return localStorage.getItem(TOUR_KEY) ? 'off' : 'invite'; }
  catch { return 'off'; }
}

const FEEDBACK_KEY = 'doclume-feedback-state-v1';

function readFeedbackState(): FeedbackState | null {
  try {
    const raw = JSON.parse(localStorage.getItem(FEEDBACK_KEY) ?? 'null') as unknown;
    return raw === 'up' || raw === 'down' || raw === 'dismissed' ? raw : null;
  } catch { return null; }
}

const USAGE_KEY = 'doclume-usage-v1';

function readUsageState(): UsageState {
  try {
    return parseUsageState(JSON.parse(localStorage.getItem(USAGE_KEY) ?? 'null'));
  } catch { return emptyUsageState(); }
}

/** Browsers that send Do Not Track opt out of usage counting entirely. */
function browserDoNotTrack(): boolean {
  try {
    return navigator.doNotTrack === '1';
  } catch { return false; }
}

/** Anonymous thumb count only. Fire-and-forget: recording never blocks the reader. */
function recordThumb(thumb: FeedbackThumb): void {
  const body = JSON.stringify({ v: 1, thumb, host: 'web' });
  try {
    if (navigator.sendBeacon(FEEDBACK_ENDPOINT_WEB, new Blob([body], { type: 'application/json' }))) return;
  } catch { /* fall through to fetch */ }
  try {
    void fetch(FEEDBACK_ENDPOINT_WEB, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch { /* offline: the click still counts locally */ }
}

export function App() {
  const [tour, setTour] = useState(initialTour);
  const isTourActive = tour !== 'invite' && tour !== 'off';

  function answerInvitation(start: boolean) {
    try { localStorage.setItem(TOUR_KEY, '1'); } catch { /* Keep the choice in this tab. */ }
    setTour(start ? 'theme' : 'off');
  }

  const [renderStatus, setRenderStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const { path, doc, saved, open, close, navigate, isSample, sample } = useReadingSession(renderStatus === 'ready');
  const home = () => navigate('/');
  const onContinue = saved.markdown ? () => navigate('/read') : undefined;
  const [documentKey, bumpDocumentKey] = useReducer((key: number) => key + 1, 0);
  const [readerTheme, setReaderTheme] = useState<ThemeId>(() => readStoredTheme() ?? preferredThemeFromBrowserScheme());
  const [focusMode, setFocusMode] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [saveWarning, setSaveWarning] = useState('');
  const [openError, setOpenError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [readerCollapsed, setReaderCollapsed] = useState(readInitialSidebarCollapsed);
  const [sampleTheme, setSampleTheme] = useState<ThemeId>();
  const [sampleCollapsed, setSampleCollapsed] = useState<boolean>();
  const theme = isSample ? sampleTheme ?? sample?.theme ?? readerTheme : readerTheme;
  const sidebarCollapsed = isSample ? sampleCollapsed ?? readerCollapsed : readerCollapsed;
  const setSidebarCollapsed = isSample ? setSampleCollapsed : setReaderCollapsed;
  const stackedTocLayout = useMediaQuery(STACKED_TOC_MQ);

  const [renderVersion, bumpRenderVersion] = useReducer((v: number) => v + 1, 0);
  const [renderRetryNonce, bumpRenderRetryNonce] = useReducer((v: number) => v + 1, 0);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [renderResult, setRenderResult] = useState<DocumentRenderResult | null>(null);
  const [activeId, setActiveId] = useState('');
  const contentRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const focusButton = useRef<HTMLButtonElement>(null);

  const setDoc = useCallback((next: DocState) => {
    setRenderStatus('idle');
    bumpDocumentKey();
    const isSaved = open(next);
    setOpenError('');
    setSaveWarning(isSaved ? '' : 'We couldn’t save this document in your browser. Keep a copy before reloading or closing this tab.');
  }, [open]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    if (isSample) return;
    setSampleTheme(undefined);
    setSampleCollapsed(undefined);
    const prefs = loadPrefs() ?? ({} as Prefs);
    savePrefs({ ...prefs, theme, sidebarCollapsed });
  }, [theme, sidebarCollapsed, isSample]);

  const toc = renderResult?.toc ?? [];

  useLayoutEffect(() => {
    if (!doc.markdown) {
      setOpenError('');
      setRenderStatus('idle');
      setRenderError(null);
      setRenderResult(null);
      return;
    }
    if (!contentRef.current) return;

    setRenderStatus('loading');
    setRenderError(null);
    setRenderResult(null);
    const themeObj = THEMES.find((t) => t.id === theme) ?? THEMES[0]!;
    const ac = new AbortController();
    const container = contentRef.current;
    const kind = detectDocumentKind(doc.name);

    void renderDocument(container, doc.markdown, themeObj, ac.signal, { kind })
      .then((result) => {
        if (ac.signal.aborted || !result) return;
        setRenderResult(result);
        setRenderStatus('ready');
      })
      .catch((err) => {
        if (ac.signal.aborted) return;
        setRenderResult(null);
        setRenderStatus('error');
        setRenderError(err instanceof Error ? err.message : null);
        console.error('Doclume: renderDocument failed', err);
      })
      .finally(() => {
        if (ac.signal.aborted) return;
        bumpRenderVersion();
      });

    return () => {
      ac.abort();
      destroyMediaViewer(container);
    };
  }, [doc.markdown, doc.name, documentKey, theme, renderRetryNonce]);

  const find = useFind({
    rootRef: contentRef,
    contentKey: renderVersion,
    ticks: true,
    topInset: 160,
    bottomInset: 40,
  });
  const setQuery = find.setQuery;

  useEffect(() => {
    if (!isTourActive) return;
    if (focusMode || !doc.markdown) setTour('off');
    else if (tour === 'find' && find.count > 0) setTour('focus');
  }, [isTourActive, tour, focusMode, doc.markdown, find.count]);

  useEffect(() => {
    setActiveId('');
    setQuery(sample?.initialQuery ?? '');
    if (sample || !doc.markdown) setFocusMode(Boolean(sample?.startInFocus));
  }, [doc, sample, setQuery]);

  useEffect(() => {
    if (!toc.length) {
      setActiveId('');
      return;
    }

    setActiveId((current) => (
      current && toc.some((item) => item.id === current) ? current : toc[0]!.id
    ));
  }, [toc]);

  useEffect(() => {
    if (!contentRef.current || !toc.length) return;
    const headingEls = toc
      .map((h) => contentRef.current!.querySelector(`#${CSS.escape(h.id)}`))
      .filter(Boolean) as HTMLElement[];
    const headingMap = new Map(headingEls.map((el) => [el.id, el] as const));

    const visible = new Map<string, number>();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) visible.set(e.target.id, e.intersectionRatio);
        else visible.delete(e.target.id);
      });
      let best: string | null = null, bestTop = Infinity;
      visible.forEach((_, id) => {
        const el = headingMap.get(id);
        if (!el) return;
        const top = el.getBoundingClientRect().top;
        if (top < bestTop) { bestTop = top; best = id; }
      });
      if (best) { setActiveId(best); return; }
      let cand = toc[0]?.id ?? '', candTop = -Infinity;
      headingEls.forEach((el) => {
        const top = el.getBoundingClientRect().top;
        if (top < 120 && top > candTop) { candTop = top; cand = el.id; }
      });
      setActiveId(cand);
    }, { rootMargin: '-80px 0px -60% 0px', threshold: [0, 0.5, 1] });

    headingEls.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [toc]);

  useEffect(() => {
    if (path === '/brand') return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
      }
      if (path === '/read' && (e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFocusMode((f) => !f);
      }
      if (e.key === 'Escape' && focusMode && !e.defaultPrevented) setFocusMode(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [focusMode, path]);

  const readFile = useCallback(async (file: File) => {
    try {
      const markdown = await file.text();
      if (!markdown.trim()) {
        setOpenError(`${file.name} is empty. Open a file with text.`);
        return;
      }
      setDoc({ markdown, name: file.name });
    } catch {
      setOpenError(`Could not read ${file.name}. Try another file or paste the text.`);
    }
  }, [setDoc]);

  useEffect(() => {
    if (path === '/brand') return;
    let counter = 0;
    const onDragEnter = (e: DragEvent) => { e.preventDefault(); counter++; if (e.dataTransfer?.types?.includes('Files')) setDragActive(true); };
    const onDragLeave = (e: DragEvent) => { e.preventDefault(); if (--counter <= 0) { setDragActive(false); counter = 0; } };
    const onDragOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => { e.preventDefault(); setDragActive(false); counter = 0; const f = e.dataTransfer?.files?.[0]; if (f) readFile(f); };
    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, [path, readFile]);

  useLayoutEffect(() => {
    if (document.body.classList.contains('is-focus') === focusMode) return;
    document.body.classList.toggle('is-focus', focusMode);
    focusButton.current?.focus({ preventScroll: true });
  }, [focusMode]);

  function loadSample() {
    setOpenError('');
    navigate('/read', { ...DEFAULT_SAMPLE, theme: readerTheme });
  }

  const renderPasted = useCallback((text: string) => {
    setDoc({ markdown: text, name: 'Pasted Markdown' });
    setPasteOpen(false);
  }, [setDoc]);

  const jumpToHeading = useCallback((id: string) => {
    const el = contentRef.current?.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!el) return;
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
    const inset = document.querySelector('.topbar')?.getBoundingClientRect().height ?? 0;
    window.scrollTo({
      top: window.scrollY + el.getBoundingClientRect().top - inset - 16,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
    setActiveId(id);
  }, []);

  const stats = useMemo(() => {
    if (!renderResult) return null;
    return { ...renderResult.stats, headings: toc.length };
  }, [renderResult, toc]);

  function onBrand(event: React.MouseEvent<HTMLAnchorElement>) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate('/brand');
  }

  const hasDocument = Boolean(doc.markdown);
  const alertMessage = openError || (hasDocument && !isSample && saveWarning);

  /* One-time feedback invitation: shown once per browser, settled forever. */
  const [feedbackSettled, setFeedbackSettled] = useState<FeedbackState | null>(readFeedbackState);
  const [feedbackAnswer, setFeedbackAnswer] = useState<FeedbackThumb | null>(null);
  const feedbackSettledRef = useRef(feedbackSettled);
  const feedbackShownRef = useRef(false);
  const feedbackIdentity = `${documentKey}|${path}|${isSample ? 'sample' : doc.name}`;
  const feedbackKeyRef = useRef(feedbackIdentity);

  const settleFeedback = useCallback((state: FeedbackState) => {
    feedbackSettledRef.current = state;
    setFeedbackSettled(state);
    try { localStorage.setItem(FEEDBACK_KEY, JSON.stringify(state)); } catch { /* Keep the choice in this tab. */ }
  }, []);

  // An unanswered prompt settles as dismissed on doc switch, navigation away, or unload.
  useEffect(() => {
    if (Object.is(feedbackKeyRef.current, feedbackIdentity)) return;
    feedbackKeyRef.current = feedbackIdentity;
    setFeedbackAnswer(null);
    if (feedbackShownRef.current && !feedbackSettledRef.current) settleFeedback('dismissed');
    feedbackShownRef.current = false;
  }, [feedbackIdentity, settleFeedback]);

  useEffect(() => {
    const onPageHide = (): void => {
      if (feedbackShownRef.current && !feedbackSettledRef.current) settleFeedback('dismissed');
    };
    window.addEventListener('pagehide', onPageHide);
    return () => window.removeEventListener('pagehide', onPageHide);
  }, [settleFeedback]);

  const feedbackTriggerShown = useFeedbackTrigger({
    articleRef: contentRef,
    words: stats?.words ?? 0,
    enabled: !feedbackSettled && !isSample && !focusMode && !isTourActive && renderStatus === 'ready',
    resetKey: documentKey,
  });
  useEffect(() => {
    if (feedbackTriggerShown) feedbackShownRef.current = true;
  }, [feedbackTriggerShown]);

  const feedbackPromptVisible =
    path === '/read' && renderStatus === 'ready' &&
    hasDocument && !isSample && !focusMode && !isTourActive &&
    (feedbackAnswer !== null || (!feedbackSettled && feedbackTriggerShown));
  const onFeedbackThumb = (thumb: FeedbackThumb) => {
    recordThumb(thumb);
    settleFeedback(thumb);
    setFeedbackAnswer(thumb);
  };
  const onFeedbackGive = () => {
    if (!feedbackAnswer) return;
    window.open(feedbackComposerUrl(feedbackAnswer, 'web'), '_blank', 'noopener,noreferrer');
    setFeedbackAnswer(null);
  };
  const onFeedbackDismiss = () => {
    if (feedbackAnswer) setFeedbackAnswer(null);
    else settleFeedback('dismissed');
  };

  /* Anonymous repeat-usage milestones: distinct qualifying days, counted locally. */
  const doNotTrack = browserDoNotTrack();
  const [usageState, setUsageState] = useState<UsageState>(readUsageState);
  const usageStateRef = useRef(usageState);
  const usageOptedOut = usageState.optedOut || doNotTrack;
  const privacyRef = useRef<HTMLDialogElement>(null);
  const showPrivacy = useCallback(() => { privacyRef.current?.showModal(); }, []);

  const persistUsage = useCallback((next: UsageState) => {
    usageStateRef.current = next;
    setUsageState(next);
    try { localStorage.setItem(USAGE_KEY, JSON.stringify(next)); } catch { /* Keep the choice in this tab. */ }
  }, []);

  const flushInFlightRef = useRef<Promise<void> | null>(null);

  // Send pending milestones; failures stay pending and retry on the next visit.
  // Concurrent calls share one run, and another tab's opt-out wins over this
  // tab's stale pending list — storage is re-read before every send.
  const flushUsagePending = useCallback((): Promise<void> => {
    if (flushInFlightRef.current) return flushInFlightRef.current;
    const snapshot = [...usageStateRef.current.pending];
    const run = (async (): Promise<void> => {
      for (const milestone of snapshot) {
        if (usageStateRef.current.optedOut || doNotTrack) return;
        const stored = readUsageState();
        if (stored.optedOut) {
          persistUsage(stored);
          return;
        }
        try {
          const res = await fetch(USAGE_ENDPOINT_WEB, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ v: USAGE_SCHEMA_VERSION, milestone, host: 'web' }),
            keepalive: true,
          });
          if (!res.ok) return;
          persistUsage(markUsageReported(usageStateRef.current, milestone));
        } catch { return; }
      }
    })();
    flushInFlightRef.current = run;
    void run.finally(() => {
      if (flushInFlightRef.current !== run) return;
      flushInFlightRef.current = null;
      // A milestone queued while this run was in flight still needs sending.
      if (usageStateRef.current.pending.some((m) => !snapshot.includes(m))) {
        void flushUsagePending();
      }
    });
    return run;
  }, [persistUsage, doNotTrack]);

  useEffect(() => { void flushUsagePending(); }, [flushUsagePending]);

  const setUsageOptedOut = useCallback((optedOut: boolean) => {
    if (doNotTrack) return;
    // Reported milestones survive the toggle so re-enabling never re-sends one.
    const reported = usageStateRef.current.reported;
    persistUsage(optedOut ? optOutUsageState(usageStateRef.current) : { ...emptyUsageState(), reported });
  }, [persistUsage, doNotTrack]);

  // Re-arm the usage trigger at local midnight so a long-lived tab can count a new day.
  const todayKey = useTodayKey();

  const usageTriggerShown = useFeedbackTrigger({
    articleRef: contentRef,
    words: stats?.words ?? 0,
    enabled: !usageOptedOut && !isSample && renderStatus === 'ready',
    resetKey: `${documentKey}|${todayKey}|${usageOptedOut}`,
    dwellMinProgress: 0,
    scrollPath: false,
  });

  const recordQualifyingDay = useCallback(() => {
    if (doNotTrack) return;
    // Another tab may have opted out or counted today first. Opt-out wins;
    // otherwise the higher count is the base.
    const stored = readUsageState();
    if (stored.optedOut) {
      if (!usageStateRef.current.optedOut) persistUsage(stored);
      return;
    }
    const base = stored.count > usageStateRef.current.count ? stored : usageStateRef.current;
    const { state: next, milestone } = recordUsageDay(base, localDayKey());
    if (next !== base) persistUsage(next);
    if (milestone !== null || next.pending.length > 0) void flushUsagePending();
  }, [doNotTrack, persistUsage, flushUsagePending]);

  useEffect(() => {
    if (usageTriggerShown) recordQualifyingDay();
  }, [usageTriggerShown, recordQualifyingDay]);
  const isLoading = hasDocument && renderStatus === 'loading';
  const showSidebar = !focusMode && !sidebarCollapsed && (isLoading || toc.length > 0);
  const retryRender = useCallback(() => {
    if (!doc.markdown) return;
    setRenderStatus('loading');
    setRenderError(null);
    bumpRenderRetryNonce();
  }, [doc.markdown]);
  const body = renderStatus === 'error' ? (
    <div className="workspace workspace--error">
      <RenderErrorState
        error={renderError}
        onRetry={retryRender}
        onOpen={() => fileInputRef.current?.click()}
        onPaste={() => setPasteOpen(true)}
      />
    </div>
  ) : hasDocument || isLoading ? (
    <div className={`workspace ${!showSidebar ? 'workspace--no-toc' : ''}`}>
      {showSidebar && (
        <Sidebar
          toc={toc}
          activeId={activeId}
          onJump={jumpToHeading}
          onCollapse={() => setSidebarCollapsed(true)}
          stackedToc={stackedTocLayout}
          isLoading={isLoading}
        />
      )}
      {!isLoading && !showSidebar && toc.length > 0 && !focusMode && !stackedTocLayout && (
        <SidebarRail onExpand={() => setSidebarCollapsed(false)} />
      )}
      <ReaderPane
        key={documentKey}
        onTourInvite={tour === 'invite' ? answerInvitation : undefined}
        onClose={isSample ? home : close}
        onReturn={isSample ? onContinue : undefined}
        theme={theme}
        stats={stats ?? undefined}
        docName={doc.name}
        focusMode={focusMode}
        showRail={showSidebar}
        isLoading={isLoading}
        promptOpen={feedbackPromptVisible}
        tocTriggerVisible={stackedTocLayout && sidebarCollapsed && toc.length > 0}
        onShowToc={() => setSidebarCollapsed(false)}
        contentRef={contentRef}
      />
    </div>
  ) : null;

  const metadata = <PageMetadata path={path} />;
  if (path === '/brand') return <>{metadata}<BrandKit onHome={home} onContinue={onContinue} /></>;

  return (
    <>
      {metadata}
      {path === '/' ? (
        <LandingPage
          hasDocument={Boolean(saved.markdown)}
          onReader={() => navigate('/read')}
          onOpen={() => fileInputRef.current?.click()}
          onPaste={() => setPasteOpen(true)}
          onBrand={onBrand}
          onSample={(sample) => navigate('/read', sample)}
          onPrivacy={showPrivacy}
        />
      ) : <DocumentShell
        focusMode={focusMode}
        hasDocument={hasDocument}
        topbar={
          <Topbar
            hasDocument={hasDocument}
            theme={theme}
            onTour={() => answerInvitation(true)}
            onTheme={(id) => {
              if (isSample) setSampleTheme(id);
              else setReaderTheme(id);
              if (tour === 'theme') setTour('find');
            }}
            onOpen={() => fileInputRef.current?.click()}
            onPaste={() => setPasteOpen(true)}
            find={find}
            hasInitialQuery={Boolean(sample?.initialQuery)}
            onFocus={() => setFocusMode(true)}
            focusButton={focusButton}
            onHome={home}
          />
        }
        focusExit={
          <button ref={focusButton} className="btn focus-exit" onClick={() => setFocusMode(false)} title="Exit focus mode (Esc)">
            <Icon name="close" size={14} /> Exit focus
          </button>
        }
        body={body}
        emptyState={
          <EmptyState
            onOpen={() => fileInputRef.current?.click()}
            onPaste={() => setPasteOpen(true)}
            onSample={loadSample}
          />
        }
        footer={
          <footer className="app-footer">
            <span>© {new Date().getFullYear()} <a href={PROFILE} target="_blank" rel="noopener noreferrer">Rabis Naqvi</a></span>
            <span className="app-footer__dot" />
            <a href={FEEDBACK_COMPOSER_BASE} target="_blank" rel="noopener noreferrer">Give feedback</a>
            <span className="app-footer__dot" />
            <a href="/brand" onClick={onBrand}>Brand kit</a>
            <span className="app-footer__dot" />
            <button type="button" onClick={showPrivacy}>Privacy</button>
          </footer>
        }
      />}

      <input
        ref={fileInputRef}
        type="file"
        accept={FILE_ACCEPT}
        style={{ display: 'none' }}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) readFile(f); }}
      />

      {hasDocument && !focusMode && isTourActive && (
        <aside className="reader-tour" aria-label="Reader tour">
          <span role="status">{TOUR_STEPS[tour]}</span>
          <button className="btn" onClick={() => setTour('off')}>End tour</button>
        </aside>
      )}

      {feedbackPromptVisible && (
        <FeedbackPrompt
          state={feedbackAnswer ?? 'initial'}
          onThumb={onFeedbackThumb}
          onDismiss={onFeedbackDismiss}
          onGiveFeedback={onFeedbackGive}
          returnFocusRef={contentRef}
        />
      )}

      {hasDocument && find.ticks.length > 0 && (
        <div className="find-ticks" aria-hidden="true">
          {find.ticks.map((t, i) => (
            <i
              key={i}
              className={`find-ticks__tick${t.active ? ' find-ticks__tick--active' : ''}`}
              style={{ top: `${t.top * 100}%` }}
            />
          ))}
        </div>
      )}

      <PasteModal open={pasteOpen} onClose={() => setPasteOpen(false)} onRender={renderPasted} />

      <PrivacyDialog
        ref={privacyRef}
        optedOut={usageOptedOut}
        doNotTrack={doNotTrack}
        onUsageToggle={setUsageOptedOut}
      />

      {alertMessage && (
        <div className="open-error" role="alert">
          {alertMessage}
          <button className="btn btn--ghost" onClick={() => {
            if (openError) setOpenError('');
            else setSaveWarning('');
          }} aria-label="Dismiss error">
            <Icon name="close" />
          </button>
        </div>
      )}

      {dragActive && (
        <div className="drop-overlay">
          <div className="drop-overlay__inner">Drop a markdown, text, prompt, or template file to open</div>
        </div>
      )}
    </>
  );
}
