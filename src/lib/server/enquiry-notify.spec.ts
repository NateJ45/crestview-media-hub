// The email to the coordinators about a new enquiry, over the real migrations. Placeholder
// people only; the Sheet is a fake fetch, so nothing is ever sent.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { listEnquiries, saveEnquiry } from './enquiries';
import { RETRY_TRIES, notifyCoordinators, retryEnquiryEmails } from './enquiry-notify';
import { callAction, type SheetEnv } from './sheet';
import type { Action, ActionResult } from '../rota-types';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
	vi.spyOn(console, 'error').mockImplementation(() => {});
});

const NOW = new Date('2026-11-21T15:00:00Z');
const LIVE: SheetEnv = { SHEET_SECRET: 'a'.repeat(64), SHEET_URL: 'https://script.example/exec' };
const sam = { name: 'Sam', contact: 'sam@example.com', job: 'pp' as const };

const store = async (value = sam, sender = 'h1', now = NOW) =>
	(await saveEnquiry(db, value, sender, now)).saved!;

describe('saveEnquiry', () => {
	it('hands back the stored row only when a new one went in', async () => {
		const first = await saveEnquiry(db, sam, 'h1', NOW);
		expect(first.result).toBe('saved');
		expect(first.saved).toMatchObject({ ...sam, createdAt: NOW.toISOString() });
		expect(first.saved!.id).toBeGreaterThan(0);
		// The same contact again: nothing stored, so nothing to email about.
		expect(await saveEnquiry(db, sam, 'h2', NOW)).toEqual({ result: 'duplicate' });
		// Over the per-sender limit: the same.
		await saveEnquiry(db, { ...sam, contact: 'a@example.com' }, 'h1', NOW);
		await saveEnquiry(db, { ...sam, contact: 'b@example.com' }, 'h1', NOW);
		expect(await saveEnquiry(db, { ...sam, contact: 'c@example.com' }, 'h1', NOW)).toEqual({
			result: 'limited'
		});
	});

	it('starts with no email recorded', async () => {
		await store();
		expect((await listEnquiries(db))[0]).toMatchObject({ notify: null, notifyAt: null });
	});
});

describe('notifyCoordinators', () => {
	it('sends the form words to the Sheet as "app" and records "sent"', async () => {
		const saved = await store();
		const seen: Action[] = [];
		const call = async (_env: SheetEnv, action: Action): Promise<ActionResult> => {
			seen.push(action);
			return { ok: true, version: 'v1' };
		};
		expect(await notifyCoordinators(db, LIVE, saved, call)).toBe('sent');
		expect(seen).toEqual([
			{
				action: 'notifyEnquiry',
				by: 'app',
				name: 'Sam',
				contact: 'sam@example.com',
				job: 'ProPresenter',
				jobs: ['ProPresenter'],
				shadow: '',
				question: '',
				when: NOW.toISOString()
			}
		]);
		const row = (await listEnquiries(db))[0];
		expect(row.notify).toBe('sent');
		expect(row.notifyAt).toMatch(/^\d{4}-\d\d-\d\dT/);
	});

	it('sends every ticked job, the Sunday in words and the question (contract 1.11)', async () => {
		const saved = (
			await saveEnquiry(
				db,
				{
					...sam,
					job: 'sound',
					jobs: ['sound', 'photo'],
					sunday: '2026-11-29',
					question: 'Placeholder question?'
				},
				'h1',
				NOW
			)
		).saved!;
		const seen: Action[] = [];
		await notifyCoordinators(db, LIVE, saved, async (_e, action) => {
			seen.push(action);
			return { ok: true, version: 'v1' };
		});
		expect(seen[0]).toMatchObject({
			job: 'Sound',
			jobs: ['Sound', 'Photos'],
			shadow: 'Sunday, November 29',
			question: 'Placeholder question?'
		});
	});

	it('records "failed" when the Sheet refuses (the hourly limit, a busy rota)', async () => {
		const saved = await store();
		for (const reason of ['limited', 'locked', 'error'] as const) {
			const call = async (): Promise<ActionResult> => ({ ok: false, reason });
			expect(await notifyCoordinators(db, LIVE, saved, call)).toBe('failed');
			expect((await listEnquiries(db))[0].notify).toBe('failed');
		}
	});

	it('never throws: a thrown error or an unreachable Sheet is "failed"', async () => {
		const saved = await store();
		const boom = async (): Promise<ActionResult> => {
			throw new Error('network down');
		};
		expect(await notifyCoordinators(db, LIVE, saved, boom)).toBe('failed');
		// Through the real client with a fetch that fails.
		const viaFetch: typeof callAction = (env, action) =>
			callAction(env, action, (async () => {
				throw new Error('offline');
			}) as unknown as typeof fetch);
		expect(await notifyCoordinators(db, LIVE, saved, viaFetch)).toBe('failed');
		expect((await listEnquiries(db))[0].notify).toBe('failed');
	});

	it('does not put the name or contact in the log', async () => {
		const saved = await store();
		const call = async (): Promise<ActionResult> => ({ ok: false, reason: 'limited' });
		await notifyCoordinators(db, LIVE, saved, call);
		const logged = vi.mocked(console.error).mock.calls.flat().join(' ');
		expect(logged).toContain('limited');
		expect(logged).not.toContain('sam@example.com');
		expect(logged).not.toContain('Sam');
	});

	it('signs one text/plain POST to the Sheet URL', async () => {
		const saved = await store();
		const posts: { url: string; type: string; action: Action }[] = [];
		const fetcher = (async (url: string, init: RequestInit) => {
			const body = JSON.parse(String(init.body)) as { payload: string; sig: string };
			expect(body.sig).toMatch(/^[0-9a-f]{64}$/);
			posts.push({
				url,
				type: (init.headers as Record<string, string>)['content-type'],
				action: JSON.parse(body.payload) as Action
			});
			return new Response(JSON.stringify({ ok: true, version: 'v' }));
		}) as unknown as typeof fetch;
		const viaFetch: typeof callAction = (env, action) => callAction(env, action, fetcher);
		expect(await notifyCoordinators(db, LIVE, saved, viaFetch)).toBe('sent');
		expect(posts).toHaveLength(1);
		expect(posts[0].url).toBe(LIVE.SHEET_URL);
		expect(posts[0].type).toContain('text/plain');
		expect(posts[0].action.action).toBe('notifyEnquiry');
	});

	it('with no Sheet connected sends nothing and records nothing', async () => {
		const saved = await store();
		const call = vi.fn();
		expect(await notifyCoordinators(db, { SHEET_SECRET: 'x' }, saved, call)).toBe('skipped');
		expect(call).not.toHaveBeenCalled();
		expect((await listEnquiries(db))[0].notify).toBeNull();
	});
});

describe('retryEnquiryEmails', () => {
	const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
	const row = (id: number) =>
		db.raw.prepare(`SELECT notify, notify_tries FROM enquiries WHERE id = ?`).get(id) as {
			notify: string | null;
			notify_tries: number;
		};
	const failing = async (_e: SheetEnv, _a: Action): Promise<ActionResult> => ({
		ok: false,
		reason: 'locked'
	});

	it('tries a failed row again from the pull, and stops once it goes', async () => {
		const saved = await store();
		await notifyCoordinators(db, LIVE, saved, failing, NOW);
		expect(row(saved.id)).toEqual({ notify: 'failed', notify_tries: 0 });
		const seen: Action[] = [];
		const ok = async (_e: SheetEnv, a: Action): Promise<ActionResult> => {
			seen.push(a);
			return { ok: true, version: 'v1' };
		};
		// Too soon after the last try: nothing.
		expect(await retryEnquiryEmails(db, LIVE, later(5), ok)).toBe(0);
		expect(await retryEnquiryEmails(db, LIVE, later(20), ok)).toBe(1);
		expect(row(saved.id)).toEqual({ notify: 'sent', notify_tries: 1 });
		expect(seen).toHaveLength(1);
		// Sent rows are never emailed again.
		expect(await retryEnquiryEmails(db, LIVE, later(120), ok)).toBe(0);
		expect(seen).toHaveLength(1);
	});

	it('gives up after three retries, and leaves "Email not sent" for a leader', async () => {
		const saved = await store();
		await notifyCoordinators(db, LIVE, saved, failing, NOW);
		let tries = 0;
		const count = async (_e: SheetEnv, _a: Action): Promise<ActionResult> => {
			tries++;
			return { ok: false, reason: 'locked' };
		};
		for (let i = 1; i <= 6; i++) await retryEnquiryEmails(db, LIVE, later(i * 20), count);
		expect(tries).toBe(RETRY_TRIES);
		expect(row(saved.id)).toEqual({ notify: 'failed', notify_tries: RETRY_TRIES });
	});

	it('never touches a row that was never tried, or an old one', async () => {
		const fresh = await store();
		const old = await store({ ...sam, contact: 'old@example.com' }, 'h9', later(-3 * 24 * 60));
		await notifyCoordinators(db, LIVE, old, failing, later(-3 * 24 * 60));
		let tries = 0;
		const count = async (): Promise<ActionResult> => {
			tries++;
			return { ok: true, version: 'v1' };
		};
		expect(await retryEnquiryEmails(db, LIVE, later(30), count)).toBe(0);
		expect(tries).toBe(0);
		expect(row(fresh.id).notify).toBeNull();
	});

	it('two pulls at once email once (the claim names the count it read)', async () => {
		const saved = await store();
		await notifyCoordinators(db, LIVE, saved, failing, NOW);
		let tries = 0;
		const slow = async (): Promise<ActionResult> => {
			tries++;
			await new Promise((r) => setTimeout(r, 5));
			return { ok: true, version: 'v1' };
		};
		await Promise.all([
			retryEnquiryEmails(db, LIVE, later(20), slow),
			retryEnquiryEmails(db, LIVE, later(20), slow)
		]);
		expect(tries).toBe(1);
	});

	it('does nothing in fixture mode and never throws', async () => {
		expect(await retryEnquiryEmails(db, { SHEET_SECRET: '', SHEET_URL: '' }, NOW)).toBe(0);
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await retryEnquiryEmails(broken, LIVE, NOW)).toBe(0);
	});
});
