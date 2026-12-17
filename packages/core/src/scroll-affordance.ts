const SCROLLER_LABELS = {
  '.markdown-table-wrap': 'Scrollable table',
  '.code-block__scroll': 'Scrollable code',
  '.math-block, .math-inline': 'Scrollable equation',
  '.mermaid': 'Scrollable diagram',
};
const SCROLLER_SELECTOR = Object.keys(SCROLLER_LABELS).join(',');
const EDGE_TOLERANCE_PX = 1;

const tracked = new WeakMap<Element, string[] | null>();

function update(el: HTMLElement): void {
  const max = el.scrollWidth - el.clientWidth;
  const left = Math.abs(el.scrollLeft);
  const overflowing = max > EDGE_TOLERANCE_PX;
  el.toggleAttribute('data-scroll-left', overflowing && left > EDGE_TOLERANCE_PX);
  el.toggleAttribute('data-scroll-right', overflowing && left < max - EDGE_TOLERANCE_PX);

  const added = tracked.get(el);
  if (!overflowing) {
    if (!added) return;
    for (const name of added) el.removeAttribute(name);
    tracked.set(el, null);
    return;
  }
  if (added) return;

  const label = Object.entries(SCROLLER_LABELS).find(([selector]) => el.matches(selector))?.[1];
  const attributes: string[] = [];
  for (const [name, value] of Object.entries({ tabindex: '0', role: 'group', 'aria-label': label })) {
    if (!value || el.hasAttribute(name)) continue;
    if (name === 'aria-label' && el.hasAttribute('aria-labelledby')) continue;
    el.setAttribute(name, value);
    attributes.push(name);
  }
  tracked.set(el, attributes);
}

/**
 * Marks horizontal scrollers with `data-scroll-left` / `data-scroll-right` while
 * content is hidden on that side; CSS draws the edge fade from those flags.
 * Safe to call repeatedly: new scrollers get listeners, known ones just refresh.
 */
export function trackScrollers(root: ParentNode | null | undefined): void {
  if (!root) return;

  const resizeObserver =
    typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => {
      for (const { target } of entries) {
        const scroller = tracked.has(target) ? target : target.parentElement;
        if (scroller instanceof HTMLElement && tracked.has(scroller)) update(scroller);
      }
    }) : undefined;

  root.querySelectorAll<HTMLElement>(SCROLLER_SELECTOR).forEach((el) => {
    if (!tracked.has(el)) {
      tracked.set(el, null);
      el.addEventListener('scroll', () => update(el), { passive: true });
      // The scroller's own box doesn't change when its content grows, so watch both.
      resizeObserver?.observe(el);
      if (el.firstElementChild) resizeObserver?.observe(el.firstElementChild);
    }
    update(el);
  });
}
