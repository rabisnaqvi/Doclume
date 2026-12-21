import type { FeedbackHost, FeedbackThumb } from './types.js';

export const FEEDBACK_MIN_WORDS = 300;
export const FEEDBACK_MIN_DWELL_MS = 30_000;
export const FEEDBACK_MIN_PROGRESS = 0.9;
export const FEEDBACK_MIN_DWELL_PROGRESS = 0.5;
/** Anonymous thumb counter. Payload is exactly `{v:1, thumb, host}` — nothing about the document. */
export const FEEDBACK_ENDPOINT = 'https://doclume.rabisnaqvi.workers.dev/api/feedback';
/** Same-origin path for the web client, which shares an origin with the Worker in production. */
export const FEEDBACK_ENDPOINT_WEB = '/api/feedback';
export const FEEDBACK_COMPOSER_BASE =
  'https://github.com/rabisnaqvi/doclume/discussions/new?category=feedback';

/** Reading progress 0..1: how far the viewport bottom has travelled through the article. */
export function readingProgress(articleTop: number, articleHeight: number, viewportHeight: number): number {
  if (articleHeight <= 0) return 1;
  const progress = (viewportHeight - articleTop) / articleHeight;
  return Math.min(1, Math.max(0, progress));
}

export function feedbackComposerUrl(thumb: FeedbackThumb, host: FeedbackHost): string {
  // No `?` or `:` in the body: GitHub's composer decodes the `body` param with
  // decodeURI semantics, which leaves reserved escapes (%3F, %3A) literal.
  const prompt =
    thumb === 'up'
      ? 'What worked well while reading in Doclume.'
      : 'What could be better in Doclume.';
  const body = `${prompt}\n\nHost - ${host}`;
  return `${FEEDBACK_COMPOSER_BASE}&body=${encodeURIComponent(body)}`;
}
