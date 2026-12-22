import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { bootstrapRoot, destroyMediaViewer, detectDocumentKind, renderDocument, THEMES, type Theme } from '@doclume/core';
import { FeedbackPrompt, FindControls, useFind, type FeedbackPromptState } from '@doclume/core/react';
import { PrivacyDialog } from './components/privacy-dialog.js';
import table from '../../../tests/fixtures/resizable-table.md?raw';
import rich from '../../../tests/fixtures/rich.md?raw';
import wide from '../../../tests/fixtures/scroll-affordance.md?raw';
import search from '../../../tests/fixtures/search.md?raw';
import template from '../../../tests/fixtures/template.md.njk?raw';
import '@doclume/core/css/themes.css';
import '@doclume/core/css/markdown.css';
import './fonts.css';
import './app.css';
import './gallery.css';

const EXAMPLES = [
  { label: 'Search', markdown: search },
  { label: 'Markdown coverage', markdown: null },
  { label: 'Table and image', markdown: rich },
  { label: 'Resizable table', markdown: table },
  { label: 'Wide content', markdown: wide },
  { label: 'Template', markdown: template, name: 'template.md.njk' },
  { label: 'Long strings', markdown: `# Long strings\n\n${'Doclume'.repeat(36)}` },
];

const SEARCH_STATES = [
  { label: 'Empty', query: '' },
  { label: 'Matches', query: '\\b\\w{6,}\\b', regex: true },
  { label: 'No results', query: 'nothing-matches-this' },
  { label: 'Invalid pattern', query: '(', regex: true },
  { label: 'Long query', query: 'Doclume'.repeat(20) },
];

const FEEDBACK_STATES = [
  { label: 'None', value: '' },
  { label: 'Initial', value: 'initial' },
  { label: 'Thumbs up', value: 'up' },
  { label: 'Thumbs down', value: 'down' },
];

const params = new URLSearchParams(location.search);

function Gallery() {
  const [example, setExample] = useState(EXAMPLES[0].label);
  const [state, setState] = useState(SEARCH_STATES[0].label);
  const [feedback, setFeedback] = useState('');
  const [privacy, setPrivacy] = useState('');
  const [width, setWidth] = useState('');

  return (
    <main className="gallery">
      <header className="gallery__controls">
        <h1>Theme gallery</h1>
        <label>
          Document
          <select value={example} onChange={(e) => setExample(e.target.value)}>
            {EXAMPLES.map(({ label }) => <option key={label}>{label}</option>)}
          </select>
        </label>
        <label>
          Search state
          <select value={state} onChange={(e) => setState(e.target.value)}>
            {SEARCH_STATES.map(({ label }) => <option key={label}>{label}</option>)}
          </select>
        </label>
        <label>
          Feedback state
          <select value={feedback} onChange={(e) => setFeedback(e.target.value)}>
            {FEEDBACK_STATES.map(({ label, value }) => <option key={label} value={value}>{label}</option>)}
          </select>
        </label>
        <label>
          Privacy dialog
          <select value={privacy} onChange={(e) => setPrivacy(e.target.value)}>
            <option value="">Closed</option>
            <option value="open">Open</option>
          </select>
        </label>
        <label>
          Width
          <select value={width} onChange={(e) => setWidth(e.target.value)}>
            <option value="">Fit</option>
            {[320, 360, 390, 768, 1440].map((px) => <option key={px} value={px}>{px} px</option>)}
          </select>
        </label>
      </header>
      <section className="gallery__frames" aria-label="Theme previews" tabIndex={0}>
        {THEMES.map(({ id, name }) => (
          <iframe
            key={id}
            title={name}
            src={`?${new URLSearchParams({ theme: id, example, state, feedback, privacy })}`}
            style={width ? { flex: 'none', width: Number(width) } : undefined}
          />
        ))}
      </section>
    </main>
  );
}

function Preview({ theme }: { theme: Theme }) {
  const rootRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [isReady, setIsReady] = useState(false);
  const feedbackParam = params.get('feedback');
  const [feedbackPrompt, setFeedbackPrompt] = useState<FeedbackPromptState | null>(
    feedbackParam === 'initial' || feedbackParam === 'up' || feedbackParam === 'down' ? feedbackParam : null,
  );
  const find = useFind({ rootRef, topInset: 104, contentKey: isReady });

  useEffect(() => {
    const article = rootRef.current!;
    const controller = new AbortController();
    const example = EXAMPLES.find(({ label }) => label === params.get('example')) ?? EXAMPLES[0];
    const kind = detectDocumentKind(example.name ?? '');
    const { signal } = controller;
    async function load() {
      try {
        let markdown = example.markdown;
        if (markdown === null) {
          const response = await fetch('/sample.md', { signal });
          if (!response.ok) throw new Error('Sample unavailable');
          markdown = await response.text();
        }
        await renderDocument(article, markdown, theme, signal, { kind });
        if (!signal.aborted) setIsReady(true);
      } catch {
        if (!signal.aborted) article.textContent = 'Could not load this example.';
      }
    }
    void load();

    const preset = SEARCH_STATES.find(({ label }) => label === params.get('state'));
    if (preset?.regex) find.toggle('regex');
    if (preset) find.setQuery(preset.query);

    return () => {
      controller.abort();
      destroyMediaViewer(article);
    };
  }, [theme]);

  return (
    <main className="sample">
      <header className="sample__heading">
        <h1>{theme.name}</h1>
        <div className="sample__colors">
          {['text', 'muted', 'accent', 'error', 'border', 'surface'].map((token) => (
            <span key={token} title={`--${token}`}>
              <span style={{ background: `var(--${token})` }} />
              {token}
            </span>
          ))}
        </div>
      </header>
      <div role="search" className="search">
        <FindControls find={find} inputRef={inputRef} label="Find in document" />
      </div>
      <article className="markdown" ref={rootRef} />
      {feedbackPrompt && (
        <FeedbackPrompt
          state={feedbackPrompt}
          onThumb={setFeedbackPrompt}
          onDismiss={() => setFeedbackPrompt(null)}
          onGiveFeedback={() => {}}
        />
      )}
      {params.get('privacy') === 'open' && <GalleryPrivacyDialog />}
    </main>
  );
}

function GalleryPrivacyDialog() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return <PrivacyDialog ref={ref} optedOut={false} doNotTrack={false} onUsageToggle={() => {}} />;
}

bootstrapRoot((root) => {
  const theme = THEMES.find(({ id }) => id === params.get('theme'));
  if (theme) document.documentElement.dataset.theme = theme.id;
  createRoot(root).render(theme ? <Preview theme={theme} /> : <Gallery />);
});
