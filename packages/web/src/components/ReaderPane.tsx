import { memo, type RefObject } from 'react';
import { THEMES, type ThemeId } from '@doclume/core';
import { Icon } from './Icon.js';

interface Stats {
  words: number;
  minutes: number;
  headings: number;
}

interface ReaderPaneProps {
  theme: ThemeId;
  stats?: Stats;
  docName: string;
  focusMode: boolean;
  showRail: boolean;
  isLoading?: boolean;
  /** Narrow layout: TOC hidden — inline control to open it (no floating rail) */
  tocTriggerVisible?: boolean;
  /** Reserve scroll room so the floating feedback prompt never covers the last lines. */
  promptOpen?: boolean;
  onTourInvite?: (start: boolean) => void;
  onClose: () => void;
  onReturn?: () => void;
  onShowToc?: () => void;
  contentRef: RefObject<HTMLElement | null>;
}

function Rail({ stats, theme, isLoading = false }: { stats?: Stats; theme: ThemeId; isLoading?: boolean }) {
  const themeMeta = THEMES.find((t) => t.id === theme) ?? THEMES[0];
  return (
    <aside className={`rail${isLoading ? ' rail--loading' : ''}`} aria-label="Document info" aria-busy={isLoading || undefined}>
      {isLoading ? (
        <>
          <div className="rail__row rail__row--loading"><span className="skeleton skeleton--icon" /><span className="skeleton skeleton--rail-line" /></div>
          <div className="rail__row rail__row--loading"><span className="skeleton skeleton--icon" /><span className="skeleton skeleton--rail-line" /></div>
          <div className="rail__row rail__row--loading"><span className="skeleton skeleton--icon" /><span className="skeleton skeleton--rail-line" /></div>
          <div className="rail__divider" />
          <div className="rail__row rail__row--loading"><span className="skeleton skeleton--icon" /><span className="skeleton skeleton--rail-line rail__row--wide" /></div>
        </>
      ) : stats ? (
        <>
          <div className="rail__row">
            <Icon name="clock" size={14} />
            <span><span className="rail__num">{stats.minutes}</span> min read</span>
          </div>
          <div className="rail__row">
            <Icon name="type" size={14} />
            <span><span className="rail__num">{stats.words.toLocaleString()}</span> words</span>
          </div>
          <div className="rail__row">
            <Icon name="hash" size={14} />
            <span><span className="rail__num">{stats.headings}</span> sections</span>
          </div>
          <div className="rail__divider" />
          <div className="rail__row">
            <span
              className="theme-swatch"
              style={{ width: 14, height: 14, borderRadius: 4, background: themeMeta.swatchBg, color: themeMeta.swatchFg, fontSize: 7 }}
            >
              A
            </span>
            <span>{themeMeta.name}</span>
          </div>
        </>
      ) : null}
    </aside>
  );
}

function ReaderPaneImpl({
  theme, stats, docName, focusMode, showRail, isLoading = false,
  tocTriggerVisible = false, promptOpen = false, onShowToc, onTourInvite, onClose, onReturn, contentRef,
}: ReaderPaneProps) {
  return (
    <>
      <main className="reader">
        {!focusMode && (
          <div className="reader__header">
            {onReturn && (
              <button className="reader__return btn btn--ghost" onClick={onReturn}>
                <Icon name="chevronLeft" /> Back to your document
              </button>
            )}
            <div className="reader__header__title-row">
              <strong className="reader__filename" title={docName || 'Untitled'}>
                {docName || 'Untitled'}
              </strong>
              {!onReturn && (
                <button className="reader__close btn btn--ghost" onClick={onClose} title="Close document" aria-label="Close document">
                  <Icon name="close" />
                </button>
              )}
              {tocTriggerVisible && onShowToc && (
                <button
                  type="button"
                  className="reader__toc-btn btn btn--ghost"
                  onClick={onShowToc}
                  title="Show table of contents"
                  aria-label="Show table of contents"
                >
                  <Icon name="chevronDown" size={14} />
                  <span>Contents</span>
                </button>
              )}
              {onTourInvite && (
                <span className="tour-invite">
                  <button onClick={() => onTourInvite(true)}>Take a tour</button>
                  <button aria-label="Dismiss tour invitation" onClick={() => onTourInvite(false)}>
                    Not now
                  </button>
                </span>
              )}
            </div>
            <div className={`reader__header__stats-row${isLoading ? ' reader__header__stats-row--loading' : ''}`} aria-busy={isLoading || undefined}>
              {isLoading ? (
                <>
                  <span className="skeleton skeleton--stat" />
                  <span className="reader__dot" aria-hidden />
                  <span className="skeleton skeleton--stat" />
                </>
              ) : stats ? (
                <>
                  <span>{stats.minutes} min read</span>
                  <span className="reader__dot" aria-hidden />
                  <span>{stats.words.toLocaleString()} words</span>
                </>
              ) : null}
            </div>
          </div>
        )}
        <div className={`reader__content${isLoading ? ' reader__content--loading' : ''}${promptOpen ? ' reader__content--padded' : ''}`} aria-busy={isLoading || undefined}>
          <div className={`skeleton markdown-skeleton${isLoading ? '' : ' markdown-skeleton--hidden'}`} aria-hidden="true">
            <div className="skeleton markdown-skeleton__line markdown-skeleton__line--title" />
            <div className="skeleton markdown-skeleton__line" />
            <div className="skeleton markdown-skeleton__line markdown-skeleton__line--wide" />
            <div className="skeleton markdown-skeleton__line" />
            <div className="skeleton markdown-skeleton__line markdown-skeleton__line--wide" />
            <div className="skeleton markdown-skeleton__line markdown-skeleton__line--narrow" />
          </div>
          <article ref={contentRef} className="markdown" tabIndex={-1} />
        </div>
      </main>
      {!focusMode && showRail && <Rail stats={stats} theme={theme} isLoading={isLoading} />}
    </>
  );
}

export const ReaderPane = memo(ReaderPaneImpl);
