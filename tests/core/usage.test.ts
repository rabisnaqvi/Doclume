import { describe, it, expect } from 'vitest';
import type { UsageState } from '../../packages/core/src/types.js';
import {
  USAGE_ENDPOINT,
  USAGE_MILESTONES,
  USAGE_SCHEMA_VERSION,
  emptyUsageState,
  localDayKey,
  markUsageReported,
  optOutUsageState,
  parseUsageState,
  recordUsageDay,
} from '../../packages/core/src/usage.js';

const day = (n: number): string => `2026-01-${`${n}`.padStart(2, '0')}`;

describe('localDayKey', () => {
  it('should format the local calendar day with zero padding', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
    expect(localDayKey(new Date(2026, 11, 25, 0, 1))).toBe('2026-12-25');
  });
});

describe('recordUsageDay', () => {
  it('should cross milestones at 1, 2, 5 and 10 distinct days only', () => {
    let state = emptyUsageState();
    const crossed: (number | null)[] = [];
    for (let n = 1; n <= 10; n++) {
      const result = recordUsageDay(state, day(n));
      state = result.state;
      crossed.push(result.milestone);
    }
    expect(crossed).toEqual([1, 2, null, null, 5, null, null, null, null, 10]);
    expect(state.count).toBe(10);
    expect(state.pending).toEqual([1, 2, 5, 10]);
    expect(state.lastDay).toBe(day(10));
  });

  it('should count the same local day once', () => {
    const first = recordUsageDay(emptyUsageState(), day(1));
    const again = recordUsageDay(first.state, day(1));
    expect(again.milestone).toBeNull();
    expect(again.state).toBe(first.state);
    expect(again.state.count).toBe(1);
  });

  it('should not count while opted out or for a malformed day', () => {
    const optedOut = recordUsageDay(optOutUsageState(), day(1));
    expect(optedOut.milestone).toBeNull();
    expect(optedOut.state.count).toBe(0);
    const bad = recordUsageDay(emptyUsageState(), '2026-1-5');
    expect(bad.milestone).toBeNull();
    expect(bad.state.count).toBe(0);
  });

  it('should not re-queue a milestone already reported', () => {
    const reported: UsageState = { ...emptyUsageState(), count: 1, lastDay: day(1), reported: [1] };
    const next = recordUsageDay(reported, day(2));
    expect(next.milestone).toBe(2);
    expect(next.state.pending).toEqual([2]);
  });

  it('should not queue a milestone that is already reported after a reset', () => {
    const reset: UsageState = { ...emptyUsageState(), reported: [1] };
    const next = recordUsageDay(reset, day(1));
    expect(next.milestone).toBeNull();
    expect(next.state.count).toBe(1);
    expect(next.state.pending).toEqual([]);
    expect(next.state.reported).toEqual([1]);
  });

  it('should keep reported milestones when opting out', () => {
    const state: UsageState = {
      ...emptyUsageState(), count: 5, lastDay: day(5), pending: [5], reported: [1, 2],
    };
    expect(optOutUsageState(state)).toEqual({ ...emptyUsageState(true), reported: [1, 2] });
  });
});

describe('markUsageReported', () => {
  it('should move a milestone from pending to reported once', () => {
    const pending: UsageState = { ...emptyUsageState(), count: 2, lastDay: day(2), pending: [1, 2] };
    const once = markUsageReported(pending, 1);
    expect(once.pending).toEqual([2]);
    expect(once.reported).toEqual([1]);
    expect(markUsageReported(once, 1)).toBe(once);
  });
});

describe('parseUsageState', () => {
  it('should round-trip a valid state and keep pending disjoint from reported', () => {
    const state = { count: 5, lastDay: day(5), pending: [2, 5, 5], reported: [1, 2], optedOut: false };
    expect(parseUsageState(state)).toEqual({
      count: 5,
      lastDay: day(5),
      pending: [5],
      reported: [1, 2],
      optedOut: false,
    });
  });

  it('should reset malformed or partial state to empty', () => {
    const empty = emptyUsageState();
    expect(parseUsageState(null)).toEqual(empty);
    expect(parseUsageState('nope')).toEqual(empty);
    expect(parseUsageState({ count: 4, lastDay: null })).toEqual(empty);
    expect(parseUsageState({ count: 'x', lastDay: day(1) })).toEqual(empty);
    expect(parseUsageState({ count: -1, lastDay: day(1) })).toEqual(empty);
  });

  it('should force the wiped shape when opted out', () => {
    expect(parseUsageState({ count: 9, lastDay: day(9), pending: [5], optedOut: true }))
      .toEqual(emptyUsageState(true));
  });

  it('should keep reported milestones in stored opted-out state', () => {
    expect(parseUsageState({ count: 9, lastDay: day(9), pending: [5], reported: [1, 2], optedOut: true }))
      .toEqual({ ...emptyUsageState(true), reported: [1, 2] });
  });

  it('should drop pending and reported milestones beyond the count', () => {
    expect(parseUsageState({ count: 0, lastDay: null, pending: [10], reported: [5], optedOut: false }))
      .toEqual(emptyUsageState());
    expect(parseUsageState({ count: 2, lastDay: day(2), pending: [5], reported: [1, 10], optedOut: false }))
      .toEqual({ count: 2, lastDay: day(2), pending: [], reported: [1], optedOut: false });
  });
});

describe('usage constants', () => {
  it('should expose schema v1 milestones and the milestone endpoint', () => {
    expect(USAGE_SCHEMA_VERSION).toBe(1);
    expect(USAGE_MILESTONES).toEqual([1, 2, 5, 10]);
    expect(USAGE_ENDPOINT.endsWith('/api/usage-milestone')).toBe(true);
  });
});
