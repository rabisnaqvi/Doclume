import { renderMarkdownWithMeta, MATH_READY_EVENT, extractToc } from './markdown.js';
import { renderMermaidDiagrams } from './mermaid.js';
import { enhanceCodeBlocks } from './code-blocks.js';
import { trackScrollers } from './scroll-affordance.js';
import { captureTableResizeState, enhanceTableResize } from './table-resize.js';
import { destroyMediaViewer, enhanceMediaViewer } from './media-viewer.js';
import { estimateReadingTime } from './stats.js';
import { stripTemplateTags } from './template.js';
import type { Theme, DocumentRenderResult, RenderOptions } from './types.js';

function labelTasks(container: Element): void {
  const tasks = container.querySelectorAll<HTMLInputElement>(
    ':is(li, li > p) > input[type="checkbox"]:disabled:first-child:not([aria-label], [aria-labelledby])',
  );
  for (const task of tasks) {
    if (task.labels?.length) continue;
    let text = '';
    for (let node = task.nextSibling; node; node = node.nextSibling) {
      if (node instanceof Element && node.matches('ol, ul')) break;
      text += node.textContent;
    }
    task.setAttribute('aria-label', text.trim() || 'Task');
  }
}

export async function renderDocument(
  container: Element,
  markdown: string,
  theme: Theme,
  signal: AbortSignal,
  options: RenderOptions = {},
): Promise<DocumentRenderResult | undefined> {
  if (signal.aborted) return;

  const { html } = renderMarkdownWithMeta(markdown, options);

  function applyDocument(content: string) {
    if (signal.aborted) return;
    destroyMediaViewer(container);
    const tableWidths = captureTableResizeState(container);
    container.innerHTML = content;
    if (signal.aborted) return;
    labelTasks(container);
    enhanceMediaViewer(container);
    enhanceCodeBlocks(container);
    enhanceTableResize(container, tableWidths);
    trackScrollers(container);
    return extractToc(container);
  }

  let toc = applyDocument(html);
  if (!toc) return;

  const view = container.ownerDocument?.defaultView ?? (typeof window !== 'undefined' ? window : undefined);

  if (view && container.querySelector('.math-pending')) {
    await new Promise<void>((resolve) => {
      if (signal.aborted) return resolve();

      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        signal.removeEventListener('abort', onAbort);
        view.removeEventListener(MATH_READY_EVENT, onMathReady);
        view.clearTimeout(timeout);
        resolve();
      };

      const onAbort = (): void => finish();
      const onMathReady = (_event: Event): void => {
        if (signal.aborted) return finish();

        const updated = renderMarkdownWithMeta(markdown, options);

        toc = applyDocument(updated.html) ?? toc;
        finish();
      };

      const timeout = view.setTimeout(finish, 2000);

      signal.addEventListener('abort', onAbort, { once: true });
      view.addEventListener(MATH_READY_EVENT, onMathReady, { once: true });

      if (signal.aborted) finish();
    });
  }

  if (signal.aborted) return;

  const raf: ((cb: FrameRequestCallback) => number) | undefined =
    view && typeof view.requestAnimationFrame === 'function'
      ? view.requestAnimationFrame.bind(view)
      : (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : undefined);

  if (view) {
    await new Promise<void>((resolve) => {
      if (signal.aborted) return resolve();

      let done = false;
      const finish = (): void => {
        if (done) return;
        done = true;
        signal.removeEventListener('abort', handleAbort);
        resolve();
      };

      const handleAbort = (): void => finish();
      signal.addEventListener('abort', handleAbort, { once: true });

      if (raf) {
        raf(() => finish());
        return;
      }

      setTimeout(() => finish(), 0);
    });
    if (signal.aborted) return;

    await renderMermaidDiagrams(container, theme.mermaidTheme, { signal });
    trackScrollers(container);
  }

  if (signal.aborted) return;

  return {
    html: container.innerHTML,
    toc,
    stats: estimateReadingTime(options.kind === 'template' ? stripTemplateTags(markdown) : markdown),
  };
}
