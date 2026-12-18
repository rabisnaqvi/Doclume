import { useState } from 'react';
import { GITHUB } from '../project-links.js';
import logo from '../../../../assets/brand/logos/doclume.svg';
import inverse from '../../../../assets/brand/logos/doclume-inverse.svg';
import symbol from '../../../../assets/brand/logos/symbol.svg';
import engrossed from '../../../../assets/brand/morris/engrossed.png';
import footnote from '../../../../assets/brand/morris/footnote.png';
import waiting from '../../../../assets/brand/morris/waiting.png';
import lost from '../../../../assets/brand/morris/lost.png';
import tornPage from '../../../../assets/brand/morris/torn-page.png';
import asleep from '../../../../assets/brand/morris/asleep.png';
import collection from '../../../../assets/brand/marketing/collection.png';
import tokens from '../../../../assets/brand/tokens.css?raw';
import '../../../../assets/brand/tokens.css';
import './brand-kit.css';

const LOGOS = [
  { label: 'Primary logo', src: logo, file: 'doclume' },
  { label: 'Inverse logo', src: inverse, file: 'doclume-inverse' },
  { label: 'Symbol', src: symbol, file: 'symbol' },
];

const POSES = [
  { name: 'Engrossed', src: engrossed },
  { name: 'Footnote', src: footnote },
  { name: 'Waiting', src: waiting },
  { name: 'Lost', src: lost },
  { name: 'Torn page', src: tornPage },
  { name: 'Asleep', src: asleep },
];

const PALETTE = Array.from(tokens.matchAll(/--brand-([a-z]+):\s*(#[\da-f]{6})/gi));

function MorrisGallery() {
  const [pose, setPose] = useState(POSES[0]);
  const filename = pose.name.toLowerCase().replace(' ', '-');

  return (
    <section className="spread">
      <div>
        <h2>Morris the moth</h2>
        <p>
          Six poses. In five of them, he’s awake. Give him a light background and leave room for the antennae.
        </p>
        <div className="poses" role="group" aria-label="Morris poses">
          {POSES.map((item) => (
            <button key={item.name} aria-pressed={pose === item} onClick={() => setPose(item)}>
              {item.name}
            </button>
          ))}
        </div>
        <a href={pose.src} download={`morris-${filename}.png`}>
          Download {pose.name} (PNG)
        </a>
      </div>
      <img
        className="morris"
        src={pose.src}
        alt={`Morris the moth — ${pose.name}`}
        width="1536"
        height="1024"
      />
    </section>
  );
}

interface BrandKitProps {
  onHome: () => void;
  onContinue?: () => void;
}

export function BrandKit({ onHome, onContinue }: BrandKitProps) {
  return (
    <main className="brand-kit">
      <nav>
        <button onClick={onHome} aria-label="Doclume, back to start">
          <img src={logo} width="160" alt="Doclume" />
        </button>
        <button onClick={onContinue ?? onHome}>{onContinue ? 'Continue reading' : 'Back home'}</button>
      </nav>
      <header className="spread">
        <div>
          <h1>Brand kit</h1>
          <p>
            Writing about Doclume? Here are the logos, illustrations and screenshots. Morris has already
            proofread everything.
          </p>
        </div>
        <div className="downloads">
          <a className="primary" href="/brand/doclume-brand-kit.zip" download>
            Download the brand kit (ZIP)
          </a>
          <a href="/brand/doclume-guidelines.pdf">Read the guidelines (PDF)</a>
        </div>
      </header>
      <section>
        <h2>The logo</h2>
        <p>
          Part open book, part moth. Use the full logo at 120 px or wider. For smaller spaces, use the symbol.
        </p>
        <div className="logos">
          {LOGOS.map(({ label, src, file }) => (
            <a key={file} href={src} download={`${file}.svg`}>
              <span className={file}>
                <img src={src} alt="" />
              </span>
              {label} (SVG)
            </a>
          ))}
        </div>
      </section>
      <MorrisGallery />
      <section>
        <h2>Colour and type</h2>
        <div className="palette">
          {PALETTE.map(([, name, hex]) => (
            <div key={name}>
              <span style={{ backgroundColor: hex }} />
              {name}
              <code>{hex.toUpperCase()}</code>
            </div>
          ))}
        </div>
        <p className="specimen">
          Writing got faster. <em>Reading didn’t.</em>
        </p>
        <p>
          Inter for everyday words. Source Serif 4 Italic for a little emphasis. JetBrains Mono for code and
          filenames.
        </p>
      </section>
      <section>
        <h2>
          One train. <em>Five ways home.</em>
        </h2>
        <p>
          Meet the 00:04 to Bell Street. The kit includes all five sample documents and the campaign artwork.
        </p>
        <img
          className="collection"
          src={collection}
          loading="lazy"
          width="1976"
          height="690"
          alt="The Bell Street collection in Lamplight, Library, Manual, Console and High Contrast"
        />
        <a href={collection} download="doclume-collection.png">
          Download the collection image (PNG)
        </a>
      </section>
      <section className="spread">
        <div>
          <h2>Motion and <em>sound</em></h2>
          <p>
            The pages fly. Morris keeps reading. The opening tune comes back on guitar.
            Three notes and a page turn close the film.
          </p>
          <a href="/#film">Watch the film · 30s</a>
        </div>
        <img
          src="/doclume-poster.jpg"
          loading="lazy"
          width="1280"
          height="720"
          alt="Morris reading by lamplight as papers pile up around him"
        />
      </section>
      <footer>
        <h2>Using the artwork</h2>
        <p>
          For reviews, talks and integrations, credit Doclume and link to <a href={GITHUB}>the project</a>.
          Give independent projects their own name and icon. For merchandise or joint campaigns, talk to the
          maintainers first.
        </p>
        <a href={`${GITHUB}/tree/main/assets/brand`}>Brand files on GitHub ↗</a>
      </footer>
    </main>
  );
}
