import { describe, it, expect, vi } from 'vitest';
import worker, { handleFeedback, handleUsageMilestone } from '../../packages/web/src/worker.js';

function fakeDb() {
  const bound: unknown[][] = [];
  const db = {
    prepare: (query: string) => ({
      bind: (...values: unknown[]) => ({
        run: async () => {
          bound.push([query, ...values]);
          return {};
        },
      }),
    }),
  };
  return { db, bound };
}

const post = (body: unknown): Request =>
  new Request('https://example.com/api/feedback', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

describe('handleFeedback', () => {
  it('should store a valid anonymous thumb event and answer 204', async () => {
    const { db, bound } = fakeDb();
    const res = await handleFeedback(post({ v: 1, thumb: 'up', host: 'web' }), db);
    expect(res.status).toBe(204);
    expect(bound).toHaveLength(1);
    expect(bound[0]).toContain('up');
    expect(bound[0]).toContain('web');
  });

  it('should reject payloads outside the allowlist without storing', async () => {
    const cases: unknown[] = [
      { v: 1, thumb: 'meh', host: 'web' },
      { v: 1, thumb: 'up', host: 'mobile' },
      { v: 2, thumb: 'up', host: 'web' },
      { v: 1, thumb: 'up', host: 'web', doc: 'secret.md' },
      { thumb: 'up', host: 'web' },
      ['up', 'web'],
    ];
    for (const body of cases) {
      const { db, bound } = fakeDb();
      const res = await handleFeedback(post(body), db);
      expect(res.status).toBe(400);
      expect(bound).toHaveLength(0);
    }
  });

  it('should reject non-JSON bodies', async () => {
    const { db, bound } = fakeDb();
    const res = await handleFeedback(post('not json'), db);
    expect(res.status).toBe(400);
    expect(bound).toHaveLength(0);
  });

  it('should not call the db prepare on invalid input', async () => {
    const prepare = vi.fn();
    const res = await handleFeedback(post({ v: 1, thumb: 'up' }), { prepare } as never);
    expect(res.status).toBe(400);
    expect(prepare).not.toHaveBeenCalled();
  });

  it('should answer a handled 500 when storage fails', async () => {
    const db = {
      prepare: () => ({
        bind: () => ({
          run: async () => { throw new Error('d1 unavailable'); },
        }),
      }),
    };
    const res = await handleFeedback(post({ v: 1, thumb: 'up', host: 'web' }), db as never);
    expect(res.status).toBe(500);
  });
});

describe('handleUsageMilestone', () => {
  const postMilestone = (body: unknown): Request =>
    new Request('https://example.com/api/usage-milestone', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  it('should store a valid anonymous milestone event and answer 204', async () => {
    for (const host of ['web', 'vscode']) {
      for (const milestone of [1, 2, 5, 10]) {
        const { db, bound } = fakeDb();
        const res = await handleUsageMilestone(
          postMilestone({ v: 1, milestone, host }), db);
        expect(res.status).toBe(204);
        expect(bound).toHaveLength(1);
        expect(bound[0]).toContain(milestone);
        expect(bound[0]).toContain(host);
        expect(bound[0]![0]).toContain('usage_milestones');
      }
    }
  });

  it('should reject payloads outside the allowlist without storing', async () => {
    const cases: unknown[] = [
      { v: 1, milestone: 3, host: 'web' },
      { v: 1, milestone: '1', host: 'web' },
      { v: 1, milestone: 1, host: 'mobile' },
      { v: 2, milestone: 1, host: 'web' },
      { v: 1, milestone: 1, host: 'web', day: '2026-01-01' },
      { v: 1, host: 'web' },
      [1, 'web'],
    ];
    for (const body of cases) {
      const { db, bound } = fakeDb();
      const res = await handleUsageMilestone(postMilestone(body), db);
      expect(res.status).toBe(400);
      expect(bound).toHaveLength(0);
    }
  });

  it('should reject non-JSON bodies and answer a handled 500 when storage fails', async () => {
    const { db } = fakeDb();
    expect((await handleUsageMilestone(postMilestone('not json'), db)).status).toBe(400);
    const failing = {
      prepare: () => ({
        bind: () => ({
          run: async () => { throw new Error('d1 unavailable'); },
        }),
      }),
    };
    const res = await handleUsageMilestone(
      postMilestone({ v: 1, milestone: 5, host: 'web' }), failing as never);
    expect(res.status).toBe(500);
  });
});

describe('worker fetch routing', () => {
  const env = {
    DB: fakeDb().db,
    ASSETS: { fetch: async () => new Response('asset', { status: 200 }) },
  };

  it('should answer 405 for non-POST feedback requests', async () => {
    const res = await worker.fetch(new Request('https://example.com/api/feedback'), env as never);
    expect(res.status).toBe(405);
  });

  it('should answer 405 for non-POST usage-milestone requests', async () => {
    const res = await worker.fetch(
      new Request('https://example.com/api/usage-milestone'), env as never);
    expect(res.status).toBe(405);
  });

  it('should fall through to assets for non-feedback paths', async () => {
    const res = await worker.fetch(new Request('https://example.com/read'), env as never);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe('asset');
  });
});
