import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
const brand = new URL('assets/brand/', root);
const output = new URL('packages/web/public/brand/', root);
const { marked } = createRequire(new URL('packages/core/package.json', root))('marked');

function buildArchive() {
  const files = [
    'LICENSE',
    'packages/web/public/doclume-poster.jpg',
    'scripts/gen-brand-logos.mjs',
    'scripts/gen-marketing.mjs',
    'scripts/gen-brand-kit.mjs',
    ...globSync('assets/brand/**/*.{svg,png,css,html,md,txt}', { cwd: root }),
  ];
  const limit = 25 * 1024 * 1024;
  return execFileSync('zip', ['-qX9', '-', ...files.sort()], { cwd: root, maxBuffer: limit });
}

async function buildGuidelines() {
  const source = new URL('README.md', brand);
  const chapters = readFileSync(source, 'utf8').trim().split(/(?=^## )/m);
  const pages = chapters.map((chapter, index) => `
    <section>
      <header><img src="logos/doclume.svg" alt="Doclume">Brand guidelines</header>
      <main>${marked(chapter)}</main>
      <footer>Made for readers. Supervised by Morris. <span>${index + 1} / ${chapters.length}</span></footer>
    </section>
  `);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(source.href);
    await page.setContent(`<!doctype html><html lang="en"><title>Doclume brand guidelines</title>
      <link rel="stylesheet" href="guidelines.css">${pages.join('')}</html>`);
    await page.evaluate(async () => {
      for (const pose of document.querySelectorAll('td a[href^="morris/"]')) {
        const image = new Image();
        image.src = pose.href;
        image.alt = '';
        pose.prepend(image);
      }
      for (const cell of document.querySelectorAll('td')) {
        if (/^#[0-9A-F]{6}$/.test(cell.textContent)) {
          cell.style.borderLeft = '26px solid ' + cell.textContent;
        }
      }
      for (const link of document.links) {
        if (link.protocol === 'file:') {
          link.href = new URL(link.getAttribute('href'), 'https://github.com/rabisnaqvi/doclume/blob/main/assets/brand/');
        }
      }
      await document.fonts.ready;
      for (const image of [...document.images]) {
        await image.decode();
        if (!image.src.includes('/morris/')) continue;
        // Embed print-sized thumbnails instead of six full-resolution illustrations.
        const canvas = document.createElement('canvas');
        canvas.width = image.width * 4;
        canvas.height = image.height * 4;
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        canvas.setAttribute('aria-label', image.alt);
        image.replaceWith(canvas);
      }
      for (const chapter of document.querySelectorAll('main')) {
        if (chapter.scrollHeight > chapter.clientHeight) {
          throw new Error('Page overflow: ' + chapter.firstElementChild.textContent);
        }
      }
    });
    return await page.pdf({ preferCSSPageSize: true, printBackground: true, tagged: true });
  } finally {
    await browser.close();
  }
}

const pdf = await buildGuidelines();
const zip = buildArchive();
writeFileSync(new URL('doclume-guidelines.pdf', output), pdf);
writeFileSync(new URL('doclume-brand-kit.zip', output), zip);
