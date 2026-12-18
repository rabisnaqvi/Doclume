import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { destroyMediaViewer, renderDocument, THEMES, type Theme, type ThemeId } from '@doclume/core';
import themes from '@doclume/core/css/themes.css?inline';
import markdownStyles from '@doclume/core/css/markdown.css?inline';
import type { Sample } from '../use-reading-session.js';
import logo from '../../../../assets/brand/logos/doclume.svg';
import symbol from '../../../../assets/brand/logos/symbol-inverse.svg';
import library from '../../../../assets/brand/samples/library.md?raw';
import lamplight from '../../../../assets/brand/samples/lamplight.md?raw';
import manual from '../../../../assets/brand/samples/manual.md?raw';
import consoleSample from '../../../../assets/brand/samples/console.md?raw';
import contrast from '../../../../assets/brand/samples/contrast.md?raw';

const SAMPLES: Record<ThemeId, string> = { library, lamplight, manual, console: consoleSample, contrast };
const TIMETABLE = manual.split('\n\n').find((block) => block.startsWith('|'))!;
const EXCERPT = [...lamplight.split('\n\n', 2), TIMETABLE].join('\n\n');
const CONSOLE = THEMES.find((theme) => theme.id === 'console')!;
const IDE_EXAMPLE = consoleSample.split('\n\n', 3).join('\n\n');
const LAMPLIGHT = THEMES.find((theme) => theme.id === 'lamplight')!;

// Give each preview its own theme root, independent of the saved reader theme.
const PREVIEW_CSS =
  (themes + markdownStyles).replaceAll('html[data-theme', '[data-theme') +
  `
  * { box-sizing: border-box }
  [data-theme] {
    position: relative;
    height: 100%;
    container-type: inline-size;
    background: var(--bg);
    font: var(--preview-size, var(--font-size))/var(--line-height) var(--body-font);
    letter-spacing: var(--letter-spacing);
    text-align: left;
  }
  .pages { height: 100%; overflow: auto; overflow-anchor: none; scrollbar-width: thin; padding: var(--preview-padding, 32px 6%) }
  .pages:has(+ .doclume-media-viewer) { visibility: hidden }
  .doclume-media-viewer { position: absolute }
  article { max-width: var(--reader-width); margin: auto }
  [data-theme] article.markdown h1 { font-size: clamp(1.5em, 8cqw, 1.9em) }
`;

function Preview({ markdown, theme }: { markdown: string; theme?: Theme }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = ref.current!;
    const controller = new AbortController();
    const article = document.createElement('article');
    if (theme) {
      const root = host.shadowRoot ?? host.attachShadow({ mode: 'open' });
      const style = document.createElement('style');
      style.textContent = PREVIEW_CSS;
      const paper = document.createElement('div');
      paper.dataset.theme = theme.id;
      article.className = 'markdown';
      paper.dataset.doclumeViewerRoot = '';
      const pages = document.createElement('div');
      pages.className = 'pages';
      pages.tabIndex = 0;
      const scrollTop = root.querySelector('.pages')?.scrollTop ?? 0;
      pages.append(article);
      paper.append(pages);
      root.replaceChildren(style, paper);
      if (scrollTop) {
        requestAnimationFrame(() => {
          pages.scrollTop = scrollTop;
        });
      }
      article.onclick = (event) => {
        const link = (event.target as Element).closest('a');
        const target = link?.hash && root.getElementById(link.hash.slice(1));
        if (target) {
          event.preventDefault();
          target.scrollIntoView({ block: 'nearest' });
          target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
      };
    } else {
      host.replaceChildren(article);
    }
    void renderDocument(article, markdown, theme ?? LAMPLIGHT, controller.signal).catch(() => {
      if (!controller.signal.aborted) article.textContent = markdown;
    });
    return () => {
      controller.abort();
      destroyMediaViewer(article);
    };
  }, [markdown, theme]);
  return <div className={theme ? 'paper' : 'plain'} ref={ref} />;
}

export function Comparison() {
  const [isRaw, setRaw] = useState(false);
  const [position, setPosition] = useState(() =>
    window.matchMedia('(max-width: 660px)').matches ? 42 : 50,
  );

  function showSource(shouldShowRaw: boolean) {
    setRaw(shouldShowRaw);
    if (position === 0) setPosition(50);
  }

  return (
    <section className="comparison center">
      <h2>
        Same Markdown. <i>A better read.</i>
      </h2>
      <p>Drag the divider to compare. Try opening the full timetable in Doclume.</p>
      <div className="bar">
        <div className="choices">
          <button aria-pressed={isRaw} onClick={() => showSource(true)}>
            Raw Markdown
          </button>
          <button aria-pressed={!isRaw} onClick={() => showSource(false)}>
            Standard preview
          </button>
        </div>
        <img src={logo} alt="Doclume" />
      </div>
      <div className="split" style={{ '--at': position + '%' } as CSSProperties}>
        <div className="left" inert={position === 0}>
          {isRaw ? <pre className="plain">{EXCERPT}</pre> : <Preview markdown={EXCERPT} />}
        </div>
        <div className="right" role="region" aria-label="Doclume comparison" inert={position === 100}>
          <Preview markdown={EXCERPT} theme={LAMPLIGHT} />
        </div>
        <div className="grip" aria-hidden="true">
          <b>↔</b>
        </div>
        <input
          aria-label="Comparison divider"
          type="range"
          value={position}
          aria-valuetext={`${position}% ${isRaw ? 'raw Markdown' : 'standard preview'}, ${100 - position}% Doclume`}
          onChange={(event) => setPosition(event.target.valueAsNumber)}
        />
      </div>
    </section>
  );
}

export function getSample(theme: ThemeId): Sample {
  const markdown = SAMPLES[theme];
  const name = markdown.split('\n')[0]!.slice(2).toLowerCase().replaceAll(' ', '-') + '.md';
  return { markdown, name, theme };
}

export const DEFAULT_SAMPLE = getSample('library');

export function ThemeShowcase({ onSample }: { onSample: (sample: Sample) => void }) {
  const [theme, setTheme] = useState(() =>
    THEMES.find((option) => option.id === history.state?.previewTheme) ?? THEMES[0]!,
  );
  const [pinned, setPinned] = useState<ThemeId | undefined>(() =>
    THEMES.find((option) => option.id === history.state?.pinnedSample)?.id,
  );
  const sample = getSample(pinned ?? theme.id);

  function select(option: Theme, documentId: ThemeId | undefined) {
    setTheme(option);
    setPinned(documentId);
    history.replaceState({ ...history.state, previewTheme: option.id, pinnedSample: documentId }, '');
  }

  return (
    <section className="themes center" id="themes">
      <div className="wrap">
        <h2>
          Make yourself <i>comfortable.</i>
        </h2>
        <p>
          Five themes. Zero Comic Sans.
          <br />
          And an unreasonable amount of thought given to paragraph spacing.
        </p>
        <div className="tabs" role="group" aria-label="Preview theme">
          {THEMES.map((option) => (
            <button
              key={option.id}
              aria-pressed={option === theme}
              onClick={() => select(option, pinned)}
            >
              <span style={{ background: option.swatchBg }} />
              {option.name}
            </button>
          ))}
        </div>
        <div className="preview-tools bottom">
          <label>
            <input
              type="checkbox"
              role="switch"
              checked={Boolean(pinned)}
              onChange={(event) => select(theme, event.target.checked ? theme.id : undefined)}
            />
            Keep this document
          </label>
          <button className="action" onClick={() => onSample({ ...sample, theme: theme.id })}>
            Open in reader ↗
          </button>
        </div>
        <div className="window">
          <div className="top bottom" style={{ background: theme.swatchBg, color: theme.swatchFg }}>
            <span aria-live="polite">{sample.name}</span>
            <span>THE 00:04 TO BELL STREET</span>
          </div>
          <div
            key={sample.name}
            className="preview"
            role="region"
            aria-label={theme.name + ' preview'}
          >
            <Preview markdown={sample.markdown} theme={theme} />
          </div>
        </div>
        <div className="below bottom">
          <i>One train. Five ways home.</i>
          <span>Scroll to read ↓</span>
        </div>
      </div>
    </section>
  );
}

export function IdeExample() {
  const [markdown, setMarkdown] = useState(IDE_EXAMPLE);
  return (
    <div className="editor window" style={{ background: CONSOLE.swatchBg, color: CONSOLE.swatchFg }}>
      <div>
        <div className="bottom">
          <label htmlFor="ide-source">Edit Markdown</label>
          <button onClick={() => setMarkdown(IDE_EXAMPLE)}>Reset example</button>
        </div>
        <textarea
          id="ide-source"
          spellCheck={false}
          value={markdown}
          onChange={(event) => setMarkdown(event.target.value)}
        />
      </div>
      <div role="region" aria-label="IDE preview">
        <div className="bottom">
          <img src={symbol} width="24" alt="" />
          Doclume · {CONSOLE.name}
        </div>
        <div className="preview">
          <Preview markdown={markdown} theme={CONSOLE} />
        </div>
      </div>
    </div>
  );
}
