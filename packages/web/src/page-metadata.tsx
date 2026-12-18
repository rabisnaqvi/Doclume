import { GITHUB, MARKETPLACE, OPEN_VSX, SITE } from './project-links.js';

export const PAGES = {
  '/': {
    title: 'Doclume · Markdown reader for the web and your IDE',
    socialTitle: 'Doclume · Someone has to read all that Markdown.',
    description: 'Read Markdown in your browser or IDE. Review AI-generated plans and specs, search diagrams and expand tables. Free, open source and no account needed.',
  },
  '/read': {
    title: 'Open a Markdown document · Doclume reader',
    socialTitle: 'Doclume · What are we reading?',
    description: 'Open a file, paste Markdown or try a sample in five reading themes. Your document opens in this browser without an upload.',
  },
  '/brand': {
    title: 'Doclume brand kit · Logos, illustrations and guidelines',
    socialTitle: 'Doclume brand kit · Meet Morris the moth',
    description: 'Download Doclume logos, Morris illustrations, brand guidelines and the five Markdown samples from the Bell Street collection.',
  },
};

export function pageRoute(path?: string) {
  const route = path?.replace(/\.html$|\/$/, '');
  return route === '/read' || route === '/brand' ? route : '/';
}

export function PageMetadata({ path }: { path: string }) {
  const route = pageRoute(path);
  const { title, socialTitle, description } = PAGES[route];
  const url = SITE + route;
  const image = SITE + '/brand/social.png';
  const alt = 'Morris the moth engrossed in a book beside the Doclume headline.';
  const schema = route === '/' ? {
    '@type': 'SoftwareApplication', applicationCategory: 'ProductivityApplication',
    name: 'Doclume', operatingSystem: 'Web, Windows, macOS, Linux',
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'USD' },
    sameAs: [GITHUB, MARKETPLACE, OPEN_VSX],
  } : { '@type': 'WebPage', name: title };

  return (
    <>
      <title data-page="">{title}</title>
      <link data-page="" rel="canonical" href={url} />
      <meta data-page="" name="description" content={description} />
      <meta data-page="" name="robots" content={route === '/read' ? 'noindex' : 'index,follow'} />
      <meta data-page="" property="og:type" content="website" />
      <meta data-page="" property="og:site_name" content="Doclume" />
      <meta data-page="" property="og:url" content={url} />
      <meta data-page="" property="og:title" content={socialTitle} />
      <meta data-page="" property="og:description" content={description} />
      <meta data-page="" property="og:image" content={image} />
      <meta data-page="" property="og:image:width" content="1200" />
      <meta data-page="" property="og:image:height" content="630" />
      <meta data-page="" property="og:image:alt" content={alt} />
      <meta data-page="" name="twitter:card" content="summary_large_image" />
      <meta data-page="" name="twitter:title" content={socialTitle} />
      <meta data-page="" name="twitter:description" content={description} />
      <meta data-page="" name="twitter:image" content={image} />
      <meta data-page="" name="twitter:image:alt" content={alt} />
      {route !== '/read' && (
        <script data-page="" type="application/ld+json">
          {JSON.stringify({ '@context': 'https://schema.org', ...schema, url, description, image })}
        </script>
      )}
    </>
  );
}
