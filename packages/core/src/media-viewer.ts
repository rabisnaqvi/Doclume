const VIEWER_CLASS = 'doclume-media-viewer';
const TRIGGER_ATTRIBUTE = 'data-doclume-viewer-trigger';
const TABLE_WRAPPER_CLASS = 'markdown-table-wrap';
const HTML_TABLE_WRAPPER_CLASS = 'markdown-table-wrap--html';
const TABLE_EXPAND_CLASS = 'markdown-table__expand';
const DIAGRAM_EXPAND_CLASS = 'mermaid__expand';
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;
const ZOOM_FACTOR = 1.25;

export const MEDIA_RESTORED_EVENT = 'doclume:media-restored';

type ViewerKind = 'image' | 'diagram' | 'table';

interface ViewerTarget {
  item: HTMLElement;
  placeholder: Comment;
  kind: ViewerKind;
  originalScrollLeft: number;
  originalZoom: string;
  originalZoomPriority: string;
}

interface BodyStyleSnapshot {
  position: string;
  top: string;
  width: string;
  overflow: string;
}

const controllers = new WeakMap<Element, MediaViewerController>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function getImageFromItem(item: HTMLElement): HTMLImageElement | null {
  return item instanceof HTMLImageElement ? item : item.querySelector('img');
}

function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>([
    'button:not([disabled])',
    'a[href]',
    'details > summary:first-of-type:not([tabindex="-1"])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(','))).filter((element) => {
    if (element.classList.contains(TABLE_EXPAND_CLASS)) return false;
    return element.getAttribute('aria-hidden') !== 'true'
      && (element.checkVisibility?.({ visibilityProperty: true }) ?? true);
  });
}

function createTableExpandButton(document: Document): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = TABLE_EXPAND_CLASS;
  button.setAttribute(TRIGGER_ATTRIBUTE, 'table');
  button.setAttribute('aria-haspopup', 'dialog');
  button.textContent = 'Open full table';
  return button;
}

function normalizeTables(container: Element): void {
  for (const table of container.querySelectorAll<HTMLTableElement>('table')) {
    if (table.closest(`.${TABLE_WRAPPER_CLASS}`)) continue;

    const wrapper = container.ownerDocument.createElement('div');
    wrapper.className = `${TABLE_WRAPPER_CLASS} ${HTML_TABLE_WRAPPER_CLASS}`;
    table.replaceWith(wrapper);
    wrapper.append(table);
  }

  container.querySelectorAll<HTMLElement>(`.${TABLE_WRAPPER_CLASS}`).forEach((wrapper) => {
    if (!wrapper.nextElementSibling?.classList.contains(TABLE_EXPAND_CLASS)) {
      wrapper.after(createTableExpandButton(container.ownerDocument));
    }
  });
}

function prepareTriggers(container: Element): void {
  container.querySelectorAll<HTMLImageElement>('img').forEach((image) => {
    const link = image.closest('a');
    if (link?.hasAttribute('href') && (link.textContent?.trim() || link.querySelectorAll('img').length > 1)) return;

    const trigger = link ?? image;
    trigger.setAttribute(TRIGGER_ATTRIBUTE, 'image');
    trigger.setAttribute('aria-haspopup', 'dialog');
    if (trigger === image) {
      image.tabIndex = 0;
      image.setAttribute('role', 'button');
      if (!image.getAttribute('aria-label')) {
        image.setAttribute('aria-label', `Open image${image.alt ? `: ${image.alt}` : ''}`);
      }
    }
  });

  container.querySelectorAll<HTMLElement>('.mermaid').forEach((diagram) => {
    diagram.setAttribute(TRIGGER_ATTRIBUTE, 'diagram');
    if (diagram.previousElementSibling?.classList.contains(DIAGRAM_EXPAND_CLASS)) return;

    const button = container.ownerDocument.createElement('button');
    button.type = 'button';
    button.className = DIAGRAM_EXPAND_CLASS;
    button.setAttribute(TRIGGER_ATTRIBUTE, 'diagram');
    button.setAttribute('aria-haspopup', 'dialog');
    button.textContent = 'Open diagram';
    diagram.before(button);
  });
}

/** Prepare tables and media triggers, and attach one delegated viewer controller. */
export function enhanceMediaViewer(container: Element): void {
  normalizeTables(container);
  prepareTriggers(container);

  const existing = controllers.get(container);
  if (existing) return;

  controllers.set(container, new MediaViewerController(container));
}

/** Close an open viewer and remove its delegated listeners before a render replaces the DOM. */
export function destroyMediaViewer(container: Element): void {
  const controller = controllers.get(container);
  controller?.destroy();
  controllers.delete(container);
}

class MediaViewerController {
  private readonly container: Element;
  private readonly document: Document;
  private readonly viewerRoot: HTMLElement | null;
  private overlay: HTMLElement | null = null;
  private viewport: HTMLElement | null = null;
  private stage: HTMLElement | null = null;
  private zoomLabel: HTMLButtonElement | null = null;
  private status: HTMLElement | null = null;
  private target: ViewerTarget | null = null;
  private restoreFocus: HTMLElement | null = null;
  private restoreScrollY = 0;
  private bodyStyle: BodyStyleSnapshot | null = null;
  private zoom = 1;
  private fitZoom = 1;
  private isFit = false;
  private resizeObserver: ResizeObserver | null = null;
  private mutationObserver: MutationObserver | null = null;
  private imageListeners: Array<() => void> = [];
  private drag: { pointerId: number; x: number; y: number; scrollLeft: number; scrollTop: number } | null = null;
  private readonly pointers = new Map<number, { x: number; y: number }>();
  private pinch: { distance: number; zoom: number } | null = null;

  constructor(container: Element) {
    this.container = container;
    this.document = container.ownerDocument;
    this.viewerRoot = container.closest('[data-doclume-viewer-root]');
    container.addEventListener('click', this.handleMediaActivation);
    container.addEventListener('keydown', this.handleMediaActivation);
  }

  destroy(): void {
    this.close();
    this.container.removeEventListener('click', this.handleMediaActivation);
    this.container.removeEventListener('keydown', this.handleMediaActivation);
  }

  private readonly handleMediaActivation = (event: Event): void => {
    if (event instanceof KeyboardEvent && event.key !== 'Enter' && event.key !== ' ') return;
    const scope = event.currentTarget;
    if (!(scope instanceof Element) || !(event.target instanceof Element)) return;
    const trigger = event.target.closest<HTMLElement>(`[${TRIGGER_ATTRIBUTE}]`);
    if (!trigger || !scope.contains(trigger)) return;

    const kind = trigger.getAttribute(TRIGGER_ATTRIBUTE);
    if (kind !== 'image' && kind !== 'diagram' && kind !== 'table') return;

    event.preventDefault();
    event.stopPropagation();
    this.open(trigger, kind);
  };

  private open(opener: HTMLElement, kind: ViewerKind): void {
    if (this.target) this.close();

    const item = this.getItem(opener, kind);
    if (!item) return;
    this.restoreFocus = kind === 'diagram' && opener === item
      ? item.previousElementSibling as HTMLElement | null
      : opener;
    this.restoreScrollY = this.document.defaultView?.scrollY ?? 0;
    const placeholder = this.document.createComment('Doclume detail viewer placeholder');
    this.target = {
      item,
      placeholder,
      kind,
      originalScrollLeft: item.scrollLeft,
      originalZoom: item.style.getPropertyValue('zoom'),
      originalZoomPriority: item.style.getPropertyPriority('zoom'),
    };
    item.replaceWith(placeholder);
    this.zoom = 1;
    if (!this.viewerRoot) this.lockDocumentScroll();
    this.createOverlay(kind, item);
    this.stage?.append(item);
    item.dataset.viewerOpen = 'true';
    this.prepareItem(kind, item);
    this.fitToView();
    this.overlay?.querySelector<HTMLButtonElement>('.doclume-media-viewer__close')?.focus();
  }

  private getItem(opener: HTMLElement, kind: ViewerKind): HTMLElement | null {
    if (kind === 'table') {
      const wrapper = opener.previousElementSibling;
      return wrapper instanceof HTMLElement && wrapper.classList.contains(TABLE_WRAPPER_CLASS) ? wrapper : null;
    }
    if (kind === 'image') return opener.closest<HTMLElement>('a') ?? opener;
    if (opener.classList.contains(DIAGRAM_EXPAND_CLASS)) {
      return opener.nextElementSibling as HTMLElement | null;
    }
    return opener;
  }

  private createOverlay(kind: ViewerKind, item: HTMLElement): void {
    const overlay = this.document.createElement('div');
    overlay.className = VIEWER_CLASS;
    overlay.setAttribute('role', 'dialog');
    if (!this.viewerRoot) overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', `${kind === 'image' ? 'Image' : kind === 'diagram' ? 'Diagram' : 'Table'} detail viewer`);

    const panel = this.document.createElement('div');
    panel.className = 'doclume-media-viewer__panel';

    const toolbar = this.document.createElement('div');
    toolbar.className = 'doclume-media-viewer__toolbar';

    const close = this.createButton('Close detail viewer', '×', 'doclume-media-viewer__close');
    close.addEventListener('click', () => this.close());
    toolbar.append(close);

    const linkHref = kind === 'image' && item instanceof HTMLAnchorElement ? item.getAttribute('href') : null;
    if (linkHref) {
      const link = this.document.createElement('a');
      link.className = 'doclume-media-viewer__link';
      link.href = linkHref;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Open link';
      link.setAttribute('aria-label', 'Open link in a new tab');
      toolbar.append(link);
    }

    const zoomOut = this.createButton('Zoom out', '−', 'doclume-media-viewer__zoom-out');
    zoomOut.addEventListener('click', () => this.setZoom(this.zoom / ZOOM_FACTOR));
    toolbar.append(zoomOut);

    this.zoomLabel = this.createButton('Reset zoom to 100 percent', '100%', 'doclume-media-viewer__zoom-value');
    this.zoomLabel.addEventListener('click', () => this.setZoom(1));
    toolbar.append(this.zoomLabel);

    const fit = this.createButton('Fit content to viewport', 'Fit', 'doclume-media-viewer__fit');
    fit.addEventListener('click', () => this.fitToView(true));
    toolbar.append(fit);

    const zoomIn = this.createButton('Zoom in', '+', 'doclume-media-viewer__zoom-in');
    zoomIn.addEventListener('click', () => this.setZoom(this.zoom * ZOOM_FACTOR));
    toolbar.append(zoomIn);

    const viewport = this.document.createElement('div');
    viewport.className = 'doclume-media-viewer__viewport';
    viewport.setAttribute('role', 'group');
    viewport.setAttribute('aria-label', 'Detail view');
    viewport.tabIndex = 0;
    viewport.addEventListener('wheel', this.handleWheel, { passive: false });
    viewport.addEventListener('pointerdown', this.handlePointerDown);
    viewport.addEventListener('pointermove', this.handlePointerMove);
    viewport.addEventListener('pointerup', this.handlePointerUp);
    viewport.addEventListener('pointercancel', this.handlePointerUp);

    const stage = this.document.createElement('div');
    stage.className = 'doclume-media-viewer__stage markdown';
    if (kind === 'table') {
      stage.addEventListener('click', this.handleMediaActivation);
      stage.addEventListener('keydown', this.handleMediaActivation);
    }
    viewport.append(stage);

    panel.append(toolbar, viewport);
    overlay.append(panel);
    overlay.addEventListener('keydown', this.handleViewerKeyDown as EventListener);
    (this.viewerRoot ?? this.document.body ?? this.document.documentElement).append(overlay);

    this.overlay = overlay;
    this.viewport = viewport;
    this.stage = stage;

    this.resizeObserver = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => {
        if (this.isFit) this.fitToView();
      })
      : null;
    this.resizeObserver?.observe(viewport);
  }

  private createButton(label: string, text: string, className: string): HTMLButtonElement {
    const button = this.document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.setAttribute('aria-label', label);
    button.textContent = text;
    return button;
  }

  private readonly preventImageNavigation = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private prepareItem(kind: ViewerKind, item: HTMLElement): void {
    if (kind === 'image') {
      item.addEventListener('click', this.preventImageNavigation);
      const image = getImageFromItem(item);
      if (!image) return;
      const onLoad = (): void => {
        this.setStatus(null);
        if (this.isFit) this.fitToView();
      };
      const onError = (): void => this.setStatus('Image failed to load. The inline fallback remains available when you close the viewer.');
      image.addEventListener('load', onLoad);
      image.addEventListener('error', onError);
      this.imageListeners.push(
        () => image.removeEventListener('load', onLoad),
        () => image.removeEventListener('error', onError),
      );
      if (!image.complete) this.setStatus('Loading image…');
      else if (image.naturalWidth === 0) onError();
    } else if (kind === 'diagram') {
      const updateStatus = (): void => {
        const svg = item.querySelector('svg');
        const width = svg?.viewBox?.baseVal.width;
        if (width) this.stage?.style.setProperty('--doclume-diagram-width', `${width}px`);
        this.setStatus(svg || item.querySelector('.mermaid__error') ? null : 'Loading diagram…');
      };
      updateStatus();
      this.mutationObserver = typeof MutationObserver === 'function' ? new MutationObserver(() => {
        updateStatus();
        if (this.isFit) this.fitToView();
      }) : null;
      this.mutationObserver?.observe(item, { childList: true, subtree: true });
    }
  }

  private setStatus(message: string | null): void {
    if (!this.viewport) return;
    if (!message) {
      this.status?.remove();
      this.status = null;
      return;
    }
    if (!this.status) {
      this.status = this.document.createElement('div');
      this.status.className = 'doclume-media-viewer__status';
      this.status.setAttribute('role', 'status');
      this.viewport.append(this.status);
    }
    this.status.textContent = message;
  }

  private setZoom(value: number): void {
    this.zoom = clamp(value, Math.min(MIN_ZOOM, this.fitZoom / 2), Math.max(MAX_ZOOM, this.fitZoom * 2));
    this.isFit = false;
    this.applyZoom();
  }

  private fitToView(resetScroll = false): void {
    if (!this.target || !this.viewport) return;
    this.isFit = true;

    const { item, kind } = this.target;
    const style = this.document.defaultView?.getComputedStyle(this.viewport);
    const padding = (parseFloat(style?.paddingLeft ?? '') || 0) + (parseFloat(style?.paddingRight ?? '') || 0);
    const availableWidth = Math.max(0, this.viewport.clientWidth - padding);
    this.fitZoom = 1;
    if (kind === 'table') {
      this.stage?.style.setProperty('--doclume-table-fit-width', `${availableWidth}px`);
    } else if (availableWidth > 0) {
      if (kind === 'image') {
        const width = getImageFromItem(item)?.naturalWidth;
        if (width) this.fitZoom = availableWidth / width;
      } else {
        const svg = item.querySelector('svg');
        const width = svg?.viewBox?.baseVal.width || (svg?.getBoundingClientRect().width ?? 0) / this.zoom;
        if (width) this.fitZoom = Math.max(1, availableWidth / width);
      }
    }
    this.zoom = this.fitZoom;
    this.applyZoom();
    if (resetScroll) {
      this.viewport.scrollLeft = 0;
      this.viewport.scrollTop = 0;
    }
  }

  private applyZoom(): void {
    if (!this.target) return;
    this.target.item.style.setProperty('zoom', String(this.zoom));
    if (this.zoomLabel) {
      const percent = `${Math.round(this.zoom * 100)}%`;
      this.zoomLabel.textContent = percent;
      this.zoomLabel.setAttribute('aria-label', `${percent} — Reset zoom to 100 percent`);
    }
  }

  private readonly handleWheel = (event: WheelEvent): void => {
    if (!event.ctrlKey || !event.deltaY) return;
    event.preventDefault();
    this.setZoom(event.deltaY < 0 ? this.zoom * 1.1 : this.zoom / 1.1);
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (!this.target || this.target.kind === 'table' || event.button !== 0 || !this.stage?.contains(event.target as Node)) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pointers.size === 2) {
      this.drag = null;
      this.pinch = { distance: this.pointerDistance(), zoom: this.zoom };
    } else {
      this.drag = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY,
        scrollLeft: this.viewport?.scrollLeft ?? 0,
        scrollTop: this.viewport?.scrollTop ?? 0,
      };
    }
    this.viewport?.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.pinch) {
      const ratio = this.pointerDistance() / Math.max(1, this.pinch.distance);
      this.setZoom(this.pinch.zoom * ratio);
      return;
    }
    if (!this.drag || this.drag.pointerId !== event.pointerId) return;
    if (this.viewport) {
      this.viewport.scrollLeft = this.drag.scrollLeft - (event.clientX - this.drag.x);
      this.viewport.scrollTop = this.drag.scrollTop - (event.clientY - this.drag.y);
    }
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    this.pointers.delete(event.pointerId);
    this.drag = null;
    this.pinch = this.pointers.size === 2 ? { distance: this.pointerDistance(), zoom: this.zoom } : null;
  };

  private pointerDistance(): number {
    const points = Array.from(this.pointers.values());
    if (points.length < 2) return 1;
    return Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
  }

  private readonly handleViewerKeyDown = (event: KeyboardEvent): void => {
    if (!this.target) return;
    event.stopPropagation();
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (!this.viewerRoot && event.key === 'Tab') {
      this.trapFocus(event);
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      this.setZoom(this.zoom * ZOOM_FACTOR);
    } else if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      this.setZoom(this.zoom / ZOOM_FACTOR);
    } else if (event.key === '0') {
      event.preventDefault();
      this.setZoom(1);
    } else if (event.key.toLowerCase() === 'f') {
      event.preventDefault();
      this.fitToView(true);
    } else if (event.key.startsWith('Arrow')) {
      event.preventDefault();
      const step = event.shiftKey ? 64 : 24;
      if (this.viewport) {
        if (event.key === 'ArrowLeft') this.viewport.scrollLeft -= step;
        if (event.key === 'ArrowRight') this.viewport.scrollLeft += step;
        if (event.key === 'ArrowUp') this.viewport.scrollTop -= step;
        if (event.key === 'ArrowDown') this.viewport.scrollTop += step;
      }
    }
  };

  private trapFocus(event: KeyboardEvent): void {
    if (!this.overlay) return;
    const focusable = getFocusable(this.overlay);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private lockDocumentScroll(): void {
    const body = this.document.body;
    if (!body) return;
    this.bodyStyle = {
      position: body.style.position,
      top: body.style.top,
      width: body.style.width,
      overflow: body.style.overflow,
    };
    body.style.position = 'fixed';
    body.style.top = `-${this.restoreScrollY}px`;
    body.style.width = '100%';
    body.style.overflow = 'hidden';
  }

  private unlockDocumentScroll(): void {
    const body = this.document.body;
    if (body && this.bodyStyle) {
      body.style.position = this.bodyStyle.position;
      body.style.top = this.bodyStyle.top;
      body.style.width = this.bodyStyle.width;
      body.style.overflow = this.bodyStyle.overflow;
    }
    this.document.defaultView?.scrollTo(0, this.restoreScrollY);
    this.bodyStyle = null;
  }

  private close(): void {
    if (!this.target) return;
    const target = this.target;
    this.resizeObserver?.disconnect();
    this.mutationObserver?.disconnect();
    this.resizeObserver = null;
    this.mutationObserver = null;
    this.imageListeners.forEach((remove) => remove());
    this.imageListeners = [];
    target.item.removeEventListener('click', this.preventImageNavigation);
    target.item.removeAttribute('data-viewer-open');
    target.item.style.setProperty('zoom', target.originalZoom, target.originalZoomPriority);
    target.placeholder.replaceWith(target.item);
    this.overlay?.remove();
    this.overlay = null;
    this.viewport = null;
    this.stage = null;
    this.zoomLabel = null;
    this.status = null;
    if (!this.viewerRoot) this.unlockDocumentScroll();
    target.item.scrollLeft = target.originalScrollLeft;
    this.target = null;
    this.pointers.clear();
    this.drag = null;
    this.pinch = null;
    const focus = this.restoreFocus;
    this.restoreFocus = null;
    focus?.focus({ preventScroll: true });
    target.item.dispatchEvent(new Event(MEDIA_RESTORED_EVENT, { bubbles: true }));
  }
}
