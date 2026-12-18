import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import type { DocState, ThemeId } from '@doclume/core';
import { pageRoute } from './page-metadata.js';

const DOC_KEY = 'doclume-last-doc-v1';
const EMPTY: DocState = { markdown: '', name: '' };

export type Sample = DocState & { theme?: ThemeId; initialQuery?: string; startInFocus?: boolean };

type SavedDocument = DocState & { scrollY?: number };

function loadDocument(): SavedDocument {
  try {
    const saved = JSON.parse(localStorage.getItem(DOC_KEY) ?? 'null');
    if (typeof saved?.markdown === 'string' && typeof saved.name === 'string') return saved;
  } catch { /* Storage may be unavailable. */ }
  return EMPTY;
}

// Another tab may have replaced the saved document since this tab opened.
function isCurrentDocument(doc: DocState) {
  const current = loadDocument();
  return current.name === doc.name && current.markdown === doc.markdown;
}

function persist(doc: SavedDocument) {
  try {
    if (doc.markdown) localStorage.setItem(DOC_KEY, JSON.stringify(doc));
    else localStorage.removeItem(DOC_KEY);
    return true;
  } catch {
    return false;
  }
}

function restoreLanding() {
  const target = document.getElementById(location.hash.slice(1));
  if (history.state?.landingY != null) window.scrollTo(0, history.state.landingY);
  else if (target) target.scrollIntoView();
  else window.scrollTo(0, 0);
}

export function useReadingSession(isReady: boolean) {
  const [saved, setSaved] = useState(loadDocument);
  const [path, setPath] = useState(() => pageRoute(location.pathname));
  const [sample, setSample] = useState<Sample | null>(() => history.state?.sample ?? null);
  const isSample = Boolean(sample);
  const doc = path === '/read' ? sample ?? saved : EMPTY;
  const position = useRef<number | null>(saved.scrollY ?? 0);

  const remember = useCallback((event?: PageTransitionEvent) => {
    if (sample || !doc.markdown || position.current !== null) return;
    if (!event?.persisted) position.current = window.scrollY;
    if (isCurrentDocument(doc)) {
      persist({ ...doc, scrollY: window.scrollY });
    }
  }, [doc, sample]);

  useLayoutEffect(() => {
    history.scrollRestoration = 'manual';
    if (path === '/') {
      restoreLanding();
    } else if (!doc.markdown || isSample) {
      window.scrollTo(0, 0);
    }
    const onPop = () => {
      const next = pageRoute(location.pathname);
      if (next === path && Boolean(history.state?.sample) === isSample) {
        if (path === '/') restoreLanding();
        return;
      }
      setSample(history.state?.sample ?? null);
      remember();
      setPath(next);
    };
    window.addEventListener('popstate', onPop);
    window.addEventListener('pagehide', remember);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('pagehide', remember);
    };
  }, [path, remember, doc, isSample]);

  useLayoutEffect(() => {
    if (isSample || !doc.markdown || !isReady || position.current === null) return;
    const frame = requestAnimationFrame(() => {
      window.scrollTo(0, position.current ?? 0);
      position.current = null;
    });
    return () => cancelAnimationFrame(frame);
  }, [isReady, doc, isSample]);

  const navigate = useCallback((next: '/' | '/read' | '/brand', preview: Sample | null = null) => {
    if (next !== '/read') remember();
    if (path === '/') {
      history.replaceState({ ...history.state, landingY: window.scrollY }, '');
    }
    const replace = path === next || history.state?.sample;
    history[replace ? 'replaceState' : 'pushState']({ sample: preview }, '', next);
    setSample(preview);
    setPath(next);
  }, [path, remember]);

  const open = useCallback((next: DocState) => {
    position.current = 0;
    setSaved(next);
    const isSaved = persist(next);
    navigate('/read');
    return isSaved;
  }, [navigate]);

  function close() {
    position.current = 0;
    setSaved(EMPTY);
    if (isCurrentDocument(doc)) persist(EMPTY);
    navigate('/');
  }

  return { path, doc, saved, open, close, navigate, isSample, sample };
}
