import { renderToStaticMarkup } from 'react-dom/server';
import type { Plugin } from 'vite';
import { PageMetadata, PAGES, pageRoute } from './src/page-metadata.js';
import { GITHUB, GUIDELINES, KIT, MARKETPLACE, OPEN_VSX, SITE } from './src/project-links.js';

type Route = keyof typeof PAGES;

const RAW = GITHUB.replace('github.com', 'raw.githubusercontent.com') + '/main';
const SAMPLE = RAW + '/assets/brand/samples/manual.md';

function Overview({ path }: { path: Route }) {
  const page = PAGES[path];
  return (
    <main className="page-overview">
      <h1>{page.title}</h1>
      <p>{page.description}</p>
      {path === '/brand' ? (
        <p><a href={KIT}>Download the brand kit (ZIP)</a> · <a href={GUIDELINES}>Read the guidelines (PDF)</a></p>
      ) : (
        <>
          <noscript>Enable JavaScript to open a document in the reader.</noscript>
          <p><a href={MARKETPLACE}>Doclume for VS Code</a> · <a href={OPEN_VSX}>Compatible editors on Open VSX</a></p>
          <p><a href={SAMPLE}>Read a sample product spec (Markdown)</a></p>
        </>
      )}
      <nav>
        {path !== '/' && <a href="/">Doclume home · </a>}
        {path !== '/read' && <a href="/read">Open reader · </a>}
        {path !== '/brand' && <a href="/brand">Brand kit · </a>}
        <a href={GITHUB}>GitHub</a>
      </nav>
    </main>
  );
}

function renderPage(html: string, path: Route) {
  const head = '</head>';
  const root = '<div id="root"></div>';
  if (!html.includes(head) || !html.includes(root)) {
    throw new Error('Expected </head> and an empty #root in the public page template');
  }
  return html
    .replace(head, renderToStaticMarkup(<PageMetadata path={path} />) + head)
    .replace(root, '<div id="root">' + renderToStaticMarkup(<Overview path={path} />) + '</div>');
}

export function publicPages(): Plugin {
  return {
    name: 'doclume-public-pages',
    enforce: 'post',
    transformIndexHtml(html, context) {
      if (!context.server || context.path !== '/index.html') return html;
      return renderPage(html, pageRoute(context.originalUrl?.split('?')[0]));
    },
    generateBundle(_, bundle) {
      const index = bundle['index.html'];
      if (index?.type !== 'asset') this.error('Missing built index.html');
      const html = String(index.source);
      index.source = renderPage(html, '/');
      const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      emit('brand.html', renderPage(html, '/brand'));
      emit('read.html', renderPage(html, '/read'));
      emit('robots.txt', `Sitemap: ${SITE}/sitemap.xml\n`);
      emit('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${SITE}/</loc></url>
  <url><loc>${SITE}/brand</loc></url>
</urlset>\n`);
      emit('llms.txt', `# Doclume

> ${PAGES['/'].description}

Documents open locally. The web reader can remember the last document and reading position in browser storage. A reader URL does not share the document.

## Product

- [Doclume](${SITE}/): Themes, interactive examples and the launch film.
- [Project README](${RAW}/README.md): Supported formats, shortcuts and setup.
- [VS Code](${MARKETPLACE}) and [Open VSX](${OPEN_VSX}): Install the extension.
- [Product spec](${SAMPLE}): Sample Markdown for review.

## Brand

- [Brand kit](${SITE}/brand): ${PAGES['/brand'].description}
- [Guidelines](${RAW}/assets/brand/README.md): Voice, artwork and usage.
`);
    },
  };
}
