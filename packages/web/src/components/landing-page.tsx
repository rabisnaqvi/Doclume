import { useEffect, useRef, useState, type MouseEventHandler } from 'react';
import { GITHUB, MARKETPLACE, OPEN_VSX, PROFILE } from '../project-links.js';
import type { Sample } from '../use-reading-session.js';
import { Comparison, DEFAULT_SAMPLE, getSample, IdeExample, ThemeShowcase } from './sample-previews.js';
import logo from '../../../../assets/brand/logos/doclume.svg';
import engrossed from '../assets/engrossed.webp';
import footnote from '../assets/footnote.webp';
import '../../../../assets/brand/tokens.css';
import spots from '../assets/spots.webp';
import { Icon } from './Icon.js';
import './landing-page.css';

interface LandingPageProps {
  hasDocument: boolean;
  onReader: () => void;
  onOpen: () => void;
  onPaste: () => void;
  onSample: (doc: Sample) => void;
  onBrand: MouseEventHandler<HTMLAnchorElement>;
}

function Film({ onOpen, onTry }: Pick<LandingPageProps, 'onOpen'> & { onTry: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'poster' | 'playing' | 'ended' | 'error'>('poster');
  const returnFocus = useRef(false);

  useEffect(() => {
    if (state === 'playing') video.current?.focus();
  }, [state]);

  function finish(result: 'ended' | 'error') {
    returnFocus.current = document.activeElement === video.current;
    setState(result);
  }

  async function play() {
    const player = video.current;
    if (!player) return;
    if (!player.src || player.error) player.src = '/doclume.mp4';
    setState('playing');
    try {
      await player.play();
    } catch {
      finish('error');
    }
  }

  return (
    <div className="still">
      <video
        ref={video}
        hidden={state !== 'playing'}
        aria-label="Doclume in 30 seconds"
        aria-description="Morris faces a mountain of Markdown. Find the last train in a plan, compare five themes and settle into Focus."
        controls
        playsInline
        onEnded={() => finish('ended')}
        onError={() => finish('error')}
      >
        <track kind="captions" src="/doclume.vtt" srcLang="en" label="English" />
      </video>
      {state === 'poster' && (
        <button className="film-play" onClick={play}>
          <img src="/doclume-poster.jpg" loading="lazy" alt="" />
          <span><b aria-hidden="true">▶ &nbsp;</b> Play film · 0:30</span>
        </button>
      )}
      {state === 'ended' && (
        <section className="film-card" aria-labelledby="film-invitation">
          <h3 id="film-invitation">Anyway, <i>what are we reading?</i></h3>
          <div className="actions">
            <button className="action solid" autoFocus={returnFocus.current} onClick={onOpen}>Open a document</button>
            <button className="action" onClick={onTry}>Try a sample</button>
          </div>
          <small>Free. Open source. No account needed.</small>
          <button onClick={play}>Replay film</button>
        </section>
      )}
      {state === 'error' && (
        <div className="film-card">
          <strong role="alert">The film couldn’t play.</strong>
          <button className="action solid" autoFocus={returnFocus.current} onClick={play}>Try again</button>
        </div>
      )}
    </div>
  );
}

const ROUTE: Sample = {
  name: 'night-service.md',
  theme: 'manual',
  markdown: `# The night service

The last train skips two stops. Open the diagram to follow the express to Bell Street.

\`\`\`mermaid
flowchart LR
  A[North Quay] --> B[Market Square] --> C[East Bank] --> D[Bell Street]
  A ==>|00:04 express| D
\`\`\`

For Market Square or East Bank, take the local at **23:42**.`,
};

export function LandingPage({ hasDocument, onReader, onOpen, onPaste, onSample, onBrand }: LandingPageProps) {
  const ide = useRef<HTMLDialogElement>(null);
  const privacy = useRef<HTMLDialogElement>(null);
  const showPrivacy = () => privacy.current?.showModal();
  const trySample = () => onSample(DEFAULT_SAMPLE);
  const actions = (
    <div className="actions">
      <button className="action solid" onClick={hasDocument ? onReader : trySample}>
        {hasDocument ? 'Continue reading' : 'Try a sample'}
      </button>
      <button className="action" onClick={onOpen}>
        <Icon name="file" size={17} />
        Open a document
      </button>
    </div>
  );
  return (
    <div className="landing" id="top">
      <nav>
        <img className="logo" src={logo} alt="Doclume" />
        <div className="row">
          <a href="#features">Features</a>
          <a href="#ide">IDE</a>
          <a href={GITHUB}>GitHub ↗</a>
          <button className="action solid" onClick={onReader}>
            {hasDocument ? 'Continue reading' : 'Open reader ↗'}
          </button>
        </div>
      </nav>
      <main>
        <div className="wrap">
          <section className="pair hero">
            <div>
              <h1>
                Someone has
                <br />
                to read all that
                <br />
                <i>Markdown.</i>
              </h1>
              <p>A Markdown reader for the web and your IDE.</p>
              <p>Find the passage that matters. Expand a wide table. Pick up exactly where you left off.</p>
              {actions}
              <div className="row">
                <button onClick={onPaste}>Paste Markdown</button>
                <a href="#themes" aria-label="Explore themes"><span>Explore&nbsp;</span>themes</a>
                <a href="#film" aria-label="Watch the film · 30s"><span>Watch the&nbsp;</span>film · 30s</a>
              </div>
              <small>
                Read in your browser. No upload required.
                <br />
                Free. Open source. No account needed.
              </small>
            </div>
            <div className="art">
              <img src={engrossed} width="1536" height="1024" alt="Morris the moth engrossed in a book" />
              <span aria-hidden="true" className="spark">
                ✳
              </span>
              <span aria-hidden="true" className="spark">
                ✳
              </span>
            </div>
          </section>
          <div aria-hidden="true" className="orn">
            ✳
          </div>
          <Comparison />
          <section className="film" id="film">
            <div className="film-copy">
              <h2>
                Writing got faster.
                <br />
                <i>Reading didn’t.</i>
              </h2>
              <p>
                That implementation plan took twelve seconds to generate. You’re going to spend the next forty
                minutes deciding whether it’s a good idea.
              </p>
            </div>
            <Film onOpen={onOpen} onTry={trySample} />
          </section>
        </div>
        <ThemeShowcase onSample={onSample} />
        <div className="wrap">
          <section id="features" className="features">
            <h2 className="center">
              For the bits you actually need to <i>understand.</i>
            </h2>
            <div className="grid">
              <div>
                <span className="spot s1">
                  <img src={spots} loading="lazy" alt="" />
                </span>
                <h3>Find the right line.</h3>
                <p>The spec mentions Saturday three times. Jump straight to each one.</p>
                <button onClick={() => onSample({ ...getSample('manual'), name: 'spec.md', initialQuery: 'Saturday' })}>
                  Find “Saturday” →
                </button>
              </div>
              <div>
                <span className="spot s2">
                  <img src={spots} loading="lazy" alt="" />
                </span>
                <h3>Get a closer look.</h3>
                <p>Which stops does the last train skip? Zoom in on the diagram, then return to your place.</p>
                <button onClick={() => onSample(ROUTE)}>See the route →</button>
              </div>
              <div>
                <span className="spot s3">
                  <img src={spots} loading="lazy" alt="" />
                </span>
                <h3>Settle in.</h3>
                <p>Six minutes until the last train. Hide the controls and read a one-minute story.</p>
                <button onClick={() => onSample({ ...getSample('lamplight'), startInFocus: true })}>
                  Read in Focus →
                </button>
              </div>
            </div>
          </section>
          <section className="center ide" id="ide">
            <div>
              <h2>
                Already in your IDE? <i>Stay there.</i>
              </h2>
              <p>Give Markdown the whole editor, or read alongside your source. Doclume keeps up as you type.
                <br />
                Try changing the title below.</p>
            </div>
            <IdeExample />
            <button className="action solid" onClick={() => ide.current?.showModal()}>
              Choose your IDE ↗
            </button>
            <dialog aria-labelledby="ide-title" ref={ide}>
              <button aria-label="Close" onClick={() => ide.current?.close()}>
                <Icon name="close" />
              </button>
              <h3 id="ide-title">Choose your IDE</h3>
              <a href={MARKETPLACE}>
                VS Code · Microsoft Marketplace ↗
              </a>
              <a href={OPEN_VSX}>Compatible editors · Open VSX ↗</a>
              <a
                href={`${GITHUB}/issues/new?title=IDE%20request%3A%20&body=Which%20IDE%20do%20you%20use%3F%20`}
              >
                Missing yours? Suggest an IDE ↗
              </a>
            </dialog>
          </section>
          <section className="pair moth">
            <img src={footnote} loading="lazy" width="1536" height="1024" alt="Morris studying a footnote" />
            <div>
              <h2>
                Meet <i>Morris.</i>
              </h2>
              <p>
                Our resident moth enjoys long documents, warm lighting and a well-structured
                table of contents.
              </p>
              <p>He’s read the entire <button onClick={showPrivacy}>privacy policy</button>.</p>
              <p>
                <i>He has some notes.</i>
              </p>
            </div>
          </section>
          <div aria-hidden="true" className="orn">
            ✳
          </div>
          <section className="end center" aria-label="Start reading">
            <h2>
              Anyway, <i>what are we reading?</i>
            </h2>
            {hasDocument ? actions : (
              <div className="actions">
                <button className="action solid" onClick={onOpen}>
                  <Icon name="file" size={17} /> Open a document
                </button>
                <button className="action" onClick={onPaste}>
                  <Icon name="paste" size={17} /> Paste Markdown
                </button>
              </div>
            )}
            <p>
              {hasDocument ? <><button onClick={onPaste}>Paste Markdown</button> or </> : 'Nothing handy? '}
              <button onClick={trySample}>{hasDocument ? 'try a sample' : 'Try a sample'}</button>
            </p>
          </section>
        </div>
      </main>
      <footer>
        <a href="#top" aria-label="Doclume, Back to top">
          <img className="logo" src={logo} alt="Doclume" />
        </a>
        <div className="row">
          <a href={GITHUB}>GitHub</a>
          <a href="#ide">IDE extension</a>
          <a href="/brand" onClick={onBrand}>
            Brand kit
          </a>
          <a href={`${GITHUB}/blob/main/CHANGELOG.md`}>Changelog</a>
          <a href={PROFILE}>Built by Rabis Naqvi</a>
          <button onClick={showPrivacy}>Privacy</button>
        </div>
        <span>
          Made for readers.
          <br />
          Supervised by Morris.
        </span>
      </footer>

      <dialog aria-labelledby="privacy-title" ref={privacy}>
        <button aria-label="Close" onClick={() => privacy.current?.close()}>
          <Icon name="close" />
        </button>
        <h3 id="privacy-title">Privacy</h3>
        <p>
          Doclume opens documents in your browser. It saves your last document and reading preferences on this
          device when browser storage is available.
        </p>
        <p>
          Use Close document in the reader to remove the saved copy. Remote images in a document may contact
          their original hosts.
        </p>
        <p>
          If you answer the one-time “Enjoying Doclume?” prompt, Doclume counts that single click
          anonymously to improve the reader. Nothing about your document is sent with it.
        </p>
      </dialog>
    </div>
  );
}
