// Run with: bun test supabase/functions/rc-process/queue.test.ts
import { describe, expect, test } from 'bun:test';
import { canQueue, progressOf, minutesFor, STALE_LOCK_MS } from './queue.ts';

const base = { status: 'confirmed', verdict: 'clear', process_status: null as string | null, process_lock_at: null as string | null };
const NOW = Date.parse('2026-12-01T15:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('canQueue', () => {
  test('a confirmed, unblocked, unprocessed check can be queued', () => { expect(canQueue(base, NOW).ok).toBe(true); expect(canQueue({ ...base, verdict: 'review' }, NOW).ok).toBe(true); });
  test('not confirmed, or blocked, cannot', () => {
    expect(canQueue({ ...base, status: 'analysed' }, NOW).ok).toBe(false);
    expect(canQueue({ ...base, verdict: 'blocked' }, NOW).ok).toBe(false);
  });
  test('done and queued are never queued again', () => {
    expect(canQueue({ ...base, process_status: 'done' }, NOW, true).ok).toBe(false);
    expect(canQueue({ ...base, process_status: 'queued' }, NOW, true).ok).toBe(false);
  });
  test('running: refused while the lock is fresh, allowed once it is stale', () => {
    expect(canQueue({ ...base, process_status: 'running', process_lock_at: ago(30_000) }, NOW).ok).toBe(false);
    expect(canQueue({ ...base, process_status: 'running', process_lock_at: ago(STALE_LOCK_MS + 1000) }, NOW).ok).toBe(true);
  });
  test('failed is only queued when the person asks to retry it', () => {
    expect(canQueue({ ...base, process_status: 'failed' }, NOW).ok).toBe(false);
    expect(canQueue({ ...base, process_status: 'failed' }, NOW, true).ok).toBe(true);
  });
  test('waiting and partly done checks can be queued (they resume where they stopped)', () => {
    expect(canQueue({ ...base, process_status: 'waiting' }, NOW).ok).toBe(true);
    expect(canQueue({ ...base, process_status: 'partial' }, NOW).ok).toBe(true);
  });
});

describe('progressOf', () => {
  test('counts finished steps and names the one in progress', () => {
    const p = progressOf([{ step: 'a', label: 'Hold', status: 'done' }, { step: 'b', label: 'Approve', status: 'ran' }, { step: 'c', label: 'Receipt', status: 'pending' }, { step: 'd', label: 'Ship', status: 'pending' }]);
    expect(p).toEqual({ done: 2, total: 4, label: 'Receipt' });
  });
  test('empty or missing steps are safe', () => { expect(progressOf(null)).toEqual({ done: 0, total: 0, label: null }); expect(progressOf([])).toEqual({ done: 0, total: 0, label: null }); });
});

describe('minutesFor', () => { test('about a minute each, at least one', () => { expect(minutesFor(1)).toBe(1); expect(minutesFor(60)).toBe(55); expect(minutesFor(0)).toBe(1); }); });
