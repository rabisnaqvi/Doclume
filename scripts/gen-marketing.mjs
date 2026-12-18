import { chromium } from '@playwright/test';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { THEMES } from '../packages/core/src/themes.ts';

const marketing = new URL('../assets/brand/marketing/', import.meta.url);
const webview = new URL('../packages/vscode/dist/webview/', import.meta.url);
const order = ['lamplight', 'library', 'manual', 'console', 'contrast'];

async function captureReader(browser, theme) {
  const markdown = readFileSync(new URL('../samples/' + theme + '.md', marketing), 'utf8');
  // Keep the Library pull quote inside the collection card.
  const viewport = theme === 'library' ? { width: 460, height: 530 } : { width: 410, height: 500 };
  const page = await browser.newPage({ viewport, deviceScaleFactor: 2 });
  await page.route('http://localhost/**', (route) => {
    const path = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    return route.fulfill({ path: fileURLToPath(new URL(path, webview)) });
  });
  await page.addInitScript((data) => {
    window.__DOCLUME_INIT__ = data;
    window.acquireVsCodeApi = () => ({ postMessage() {} });
  }, { theme, markdown });
  await page.goto('http://localhost/');
  await page.locator('article h1').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const image = await page.screenshot({ animations: 'disabled' });
  await page.close();
  return { markdown, background, src: 'data:image/png;base64,' + image.toString('base64') };
}

function populateTemplates({ previews, themes }) {
  for (const card of document.querySelectorAll('article')) {
    const logo = new Image();
    logo.className = 'logo';
    logo.src = card.classList.contains('dark') ? '../logos/doclume-inverse.svg' : '../logos/doclume.svg';
    card.prepend(logo);
  }
  for (const signature of document.querySelectorAll('[data-signature]')) {
    signature.textContent = 'Made for readers. Supervised by Morris.';
  }
  for (const image of document.querySelectorAll('[data-theme]')) {
    const preview = previews[image.dataset.theme];
    image.src = preview.src;
    image.style.backgroundColor = preview.background;
  }
  for (const [id, preview] of Object.entries(previews)) {
    const figure = document.createElement('figure');
    const image = new Image();
    image.src = preview.src;
    figure.append(image, themes.find((theme) => theme.id === id).name);
    document.querySelector('.shelf').append(figure);
  }

  const excerpt = previews.lamplight.markdown.split('\n\n').slice(0, 3).join('\n\n');
  const source = document.querySelector('pre');
  for (const part of excerpt.split(/(^# .+|\*+[^*\n]+\*+)/g)) {
    if (part.startsWith('#') || part.startsWith('*')) {
      const token = document.createElement(part.startsWith('#') ? 'strong' : 'em');
      token.textContent = part;
      source.append(token);
    } else {
      source.append(part);
    }
  }
}

async function exportCard(page, id, scale, name = id) {
  const viewport = await page.evaluate(({ id, scale, name }) => {
    for (const card of document.querySelectorAll('article')) card.hidden = card.id !== id;
    const card = document.getElementById(id);
    card.style.height = name === 'github' ? '240px' : '';
    card.style.transform = 'scale(' + scale + ')';
    return { width: Math.round(card.offsetWidth * scale), height: Math.round(card.offsetHeight * scale) };
  }, { id, scale, name });
  await page.setViewportSize(viewport);
  await page.evaluate(() => document.fonts.ready);
  const image = await page.screenshot({ animations: 'disabled' });
  if (name === 'github' && image.length >= 1_000_000) throw new Error('GitHub preview exceeds 1 MB');
  writeFileSync(new URL(name + '.png', marketing), image);
  console.log(name, viewport.width, viewport.height, image.length);
}

const browser = await chromium.launch();
try {
  const previews = {};
  for (const theme of order) previews[theme] = await captureReader(browser, theme);
  const page = await browser.newPage();
  await page.goto(new URL('templates.html', marketing).href);
  await page.evaluate(populateTemplates, { previews, themes: THEMES });
  await page.evaluate(() => Promise.all(Array.from(document.images, (image) => image.decode())));
  for (const id of ['social', 'launch', 'extension', 'morris', 'release']) {
    await exportCard(page, id, 2.5);
  }
  copyFileSync(new URL('social.png', marketing), new URL('../packages/web/public/brand/social.png', import.meta.url));
  await exportCard(page, 'social', 1280 / 480, 'github');
  await exportCard(page, 'collection', 2);
} finally {
  await browser.close();
}
