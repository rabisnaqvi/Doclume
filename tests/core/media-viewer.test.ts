import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderDocument, THEMES } from '@doclume/core';
import { destroyMediaViewer } from '../../packages/core/src/media-viewer.js';
import type { Theme } from '@doclume/core';

const theme = THEMES.find((entry) => entry.id === 'manual')! as Theme;

describe('detail viewer', () => {
  let container: HTMLDivElement;
  let scrollPosition = 0;
  const scrollYDescriptor = Object.getOwnPropertyDescriptor(window, 'scrollY');

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    scrollPosition = 0;
    vi.spyOn(window, 'scrollTo').mockImplementation((_x, y) => {
      if (typeof y === 'number') scrollPosition = y;
    });
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      get: () => scrollPosition,
    });
  });

  afterEach(() => {
    destroyMediaViewer(container);
    container.remove();
    vi.restoreAllMocks();
    if (scrollYDescriptor) Object.defineProperty(window, 'scrollY', scrollYDescriptor);
  });

  it('opens an image and restores its focus and document scroll position on close', async () => {
    await renderDocument(container, '![A diagram](https://example.test/diagram.png)', theme, new AbortController().signal);
    const image = container.querySelector<HTMLImageElement>('img')!;
    image.focus();
    window.scrollTo(0, 120);

    image.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.querySelector('img')).toBe(image);
    expect(document.body.style.position).toBe('fixed');

    image.dispatchEvent(new Event('error'));
    expect(dialog.querySelector('[role="status"]')?.textContent).toContain('Image failed to load');

    dialog.querySelector<HTMLButtonElement>('.doclume-media-viewer__close')!.click();

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.contains(image)).toBe(true);
    expect(document.activeElement).toBe(image);
    expect(document.body.style.position).toBe('');
    expect(scrollPosition).toBe(120);
  });

  it('wraps raw HTML tables and opens both table types from explicit controls', async () => {
    await renderDocument(
      container,
      '| Name | Value |\n| --- | --- |\n| A | B |\n\n<table><tr><th>Raw</th></tr><tr><td>HTML</td></tr></table>',
      theme,
      new AbortController().signal,
    );

    const wrappers = container.querySelectorAll('.markdown-table-wrap');
    expect(wrappers).toHaveLength(2);
    expect(wrappers[1].classList.contains('markdown-table-wrap--html')).toBe(true);
    const buttons = Array.from(container.querySelectorAll('button')).filter((button) => button.textContent === 'Open full table');
    expect(buttons).toHaveLength(2);

    const button = buttons[0];
    button.focus();
    button.click();

    const dialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.querySelector('table')).toBe(wrappers[0].querySelector('table'));

    dialog.querySelector<HTMLButtonElement>('.doclume-media-viewer__zoom-in')!.click();
    expect(dialog.querySelector('.doclume-media-viewer__zoom-value')?.textContent).toBe('125%');
    expect(dialog.querySelector('button[aria-label="125% — Reset zoom to 100 percent"]')).not.toBeNull();

    dialog.querySelector<HTMLButtonElement>('.doclume-media-viewer__close')!.click();
    expect(document.activeElement).toBe(button);

    const rawButton = buttons[1];
    rawButton.focus();
    rawButton.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));

    const rawDialog = document.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(rawDialog.querySelector('table')).toBe(wrappers[1].querySelector('table'));
    rawDialog.querySelector<HTMLButtonElement>('.doclume-media-viewer__close')!.click();
  });

  it('closes the viewer when the rendered document is replaced', async () => {
    await renderDocument(container, '![Preview](https://example.test/preview.png)', theme, new AbortController().signal);
    const image = container.querySelector<HTMLImageElement>('img')!;
    image.click();
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();

    await renderDocument(container, '# Updated', theme, new AbortController().signal);

    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('h1')?.textContent).toBe('Updated');
  });

  it('changes and resets zoom when using the diagram keyboard controls', async () => {
    await renderDocument(container, '```mermaid\nflowchart TD\nA-->B\n```', theme, new AbortController().signal);
    const diagram = container.querySelector<HTMLElement>('.mermaid')!;
    diagram.click();

    const viewport = document.querySelector<HTMLElement>('.doclume-media-viewer__viewport')!;
    const zoom = document.querySelector<HTMLElement>('.doclume-media-viewer__zoom-value')!;
    viewport.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
    expect(zoom.textContent).toBe('100%');
    viewport.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
    expect(zoom.textContent).toBe('125%');
    viewport.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
    expect(zoom.textContent).toBe('100%');
  });
});
