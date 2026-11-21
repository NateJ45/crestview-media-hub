// The email to the coordinators about a new enquiry, over the real migrations. Placeholder
// people only; the Sheet is a fake fetch, so nothing is ever sent.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { listEnquiries, saveEnquiry } from './enquiries';
import { notifyCoordinators } from './enquiry-notify';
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
				when: NOW.toISOString()
			}
		]);
		const row = (await listEnquiries(db))[0];
		expect(row.notify).toBe('sent');
		expect(row.notifyAt).toMatch(/^\d{4}-\d\d-\d\dT/);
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
