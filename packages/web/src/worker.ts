import type { FeedbackHost, FeedbackThumb } from '@doclume/core';

/** Minimal structural slice of D1 — avoids a workers-types dependency. */
interface D1Like {
  prepare(query: string): {
    bind(...values: unknown[]): { run(): Promise<unknown> };
  };
}

interface Env {
  DB: D1Like;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

const THUMBS: ReadonlySet<string> = new Set(['up', 'down']);
const HOSTS: ReadonlySet<string> = new Set(['web', 'vscode']);

/** Answers 204 for a valid anonymous thumb event, 400 for anything else. */
export async function handleFeedback(request: Request, db: D1Like): Promise<Response> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response('Bad request', { status: 400 });
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return new Response('Bad request', { status: 400 });
  }
  const keys = Object.keys(body).sort().join(',');
  if (keys !== 'host,thumb,v') return new Response('Bad request', { status: 400 });
  const { v, thumb, host } = body as { v?: unknown; thumb?: unknown; host?: unknown };
  if (v !== 1 || typeof thumb !== 'string' || !THUMBS.has(thumb) || typeof host !== 'string' || !HOSTS.has(host)) {
    return new Response('Bad request', { status: 400 });
  }
  try {
    await db
      .prepare('INSERT INTO feedback_events (thumb, host) VALUES (?, ?)')
      .bind(thumb as FeedbackThumb, host as FeedbackHost)
      .run();
  } catch {
    return new Response('Storage unavailable', { status: 500 });
  }
  return new Response(null, { status: 204 });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/feedback') {
      if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 });
      return handleFeedback(request, env.DB);
    }
    return env.ASSETS.fetch(request);
  },
};
