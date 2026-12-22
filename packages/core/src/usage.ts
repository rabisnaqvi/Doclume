import type { UsageMilestone, UsageState } from './types.js';

/**
 * Anonymous repeat-usage milestones. Local state only tracks how many distinct
 * days this installation/browser profile had a qualifying read; the server
 * receives exactly `{v:1, milestone, host}` when the count reaches 1, 2, 5
 * or 10 days — never an identifier, document information, or reading history.
 * Counts are per storage lifetime: cleared storage starts a new installation.
 */
export const USAGE_SCHEMA_VERSION = 1;
export const USAGE_MILESTONES: readonly UsageMilestone[] = [1, 2, 5, 10];
export const USAGE_ENDPOINT = 'https://doclume.rabisnaqvi.workers.dev/api/usage-milestone';
/** Same-origin path for the web client, which shares an origin with the Worker in production. */
export const USAGE_ENDPOINT_WEB = '/api/usage-milestone';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Local calendar day (YYYY-MM-DD) in the device timezone. */
export function localDayKey(date: Date = new Date()): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function emptyUsageState(optedOut = false): UsageState {
  return { count: 0, lastDay: null, pending: [], reported: [], optedOut };
}

export function isUsageMilestone(value: unknown): value is UsageMilestone {
  return value === 1 || value === 2 || value === 5 || value === 10;
}

function milestoneList(value: unknown): UsageMilestone[] {
  if (!Array.isArray(value)) return [];
  const found = new Set<UsageMilestone>();
  for (const item of value) if (isUsageMilestone(item)) found.add(item);
  return USAGE_MILESTONES.filter((m) => found.has(m));
}

/** Validate persisted state from host storage; anything malformed resets to empty. */
export function parseUsageState(raw: unknown): UsageState {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return emptyUsageState();
  const value = raw as Partial<UsageState>;
  // Reported milestones survive opt-out (they were already sent anonymously);
  // keeping them stops a later re-enable from re-sending milestone 1.
  if (value.optedOut === true) {
    return { ...emptyUsageState(true), reported: milestoneList(value.reported) };
  }
  const count =
    typeof value.count === 'number' && Number.isInteger(value.count) && value.count >= 0
      ? value.count
      : 0;
  const lastDay =
    typeof value.lastDay === 'string' && DAY_KEY.test(value.lastDay) ? value.lastDay : null;
  // Count and last day are written together; a partial pair cannot be trusted.
  if ((count === 0) !== (lastDay === null)) return emptyUsageState();
  // A milestone above the count was never reached; corrupt state must not send it.
  const reported = milestoneList(value.reported).filter((m) => m <= count);
  const pending = milestoneList(value.pending).filter((m) => m <= count && !reported.includes(m));
  return { count, lastDay, pending, reported, optedOut: false };
}

/**
 * Record one qualifying read. Idempotent per local day: same-day calls and
 * opted-out state change nothing. Returns the milestone crossed, if any;
 * the caller persists the state, then flushes `pending` to the server.
 */
export function recordUsageDay(
  state: UsageState,
  dayKey: string,
): { state: UsageState; milestone: UsageMilestone | null } {
  if (state.optedOut || state.lastDay === dayKey || !DAY_KEY.test(dayKey)) {
    return { state, milestone: null };
  }
  const count = state.count + 1;
  const milestone = isUsageMilestone(count) ? count : null;
  const alreadyKnown =
    milestone !== null && (state.pending.includes(milestone) || state.reported.includes(milestone));
  return {
    state: {
      ...state,
      count,
      lastDay: dayKey,
      pending: milestone !== null && !alreadyKnown ? [...state.pending, milestone] : state.pending,
    },
    milestone: milestone !== null && !alreadyKnown ? milestone : null,
  };
}

/** Move a milestone from pending to reported after the server accepts it. */
export function markUsageReported(state: UsageState, milestone: UsageMilestone): UsageState {
  if (!state.pending.includes(milestone)) return state;
  return {
    ...state,
    pending: state.pending.filter((m) => m !== milestone),
    reported: [...state.reported, milestone].sort(
      (a, b) => USAGE_MILESTONES.indexOf(a) - USAGE_MILESTONES.indexOf(b),
    ),
  };
}

/**
 * Opting out stops counting entirely and drops unsent milestones. Already
 * reported milestones are kept so re-enabling does not re-send them.
 */
export function optOutUsageState(state?: UsageState): UsageState {
  return { ...emptyUsageState(true), reported: state?.reported ?? [] };
}
