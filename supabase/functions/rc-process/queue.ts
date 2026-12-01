// rc-process / queue.ts
// Pure rules for the background queue (no network, no database), so they can be tested on their own (queue.test.ts).

export const STALE_LOCK_MS = 3 * 60_000;       // a run whose lock is older than this is treated as cut off, not as still running
export const RESUME_AFTER_MS = 4 * 60_000;     // a queued run cut off for longer than this is put back in the queue to resume

export type QueueRow = { status: string | null; verdict: string | null; process_status: string | null; process_lock_at: string | null };

// Can this check be put in the queue? `retryFailed` = the person explicitly asked to retry a failed one.
export function canQueue(r: QueueRow, now = Date.now(), retryFailed = false): { ok: boolean; why?: string } {
  if (r.status !== 'confirmed') return { ok: false, why: 'the counts are not confirmed yet' };
  if (r.verdict === 'blocked') return { ok: false, why: 'it has blocking problems' };
  const ps = r.process_status;
  if (ps === 'done') return { ok: false, why: 'it is already processed' };
  if (ps === 'queued') return { ok: false, why: 'it is already in the queue' };
  if (ps === 'running') {
    const lock = r.process_lock_at ? Date.parse(r.process_lock_at) : 0;
    if (now - lock < STALE_LOCK_MS) return { ok: false, why: 'it is being processed right now' };
  }
  if (ps === 'failed' && !retryFailed) return { ok: false, why: 'it failed earlier (retry it by itself)' };
  return { ok: true };
}

export type Step = { step: string; label: string; status: string };
// How far a run has got: steps finished, and the label of the step it is on.
export function progressOf(steps: Step[] | null | undefined): { done: number; total: number; label: string | null } {
  const list = Array.isArray(steps) ? steps : [];
  const done = list.filter(s => s.status === 'done' || s.status === 'ran').length;
  const cur = list.find(s => s.status === 'pending' || s.status === 'next' || s.status === 'failed' || s.status === 'waiting');
  return { done, total: list.length, label: cur?.label ?? null };
}

// Rough time for n checks, one after another (about a minute each).
export const minutesFor = (n: number) => Math.max(1, Math.ceil((n * 55) / 60));
