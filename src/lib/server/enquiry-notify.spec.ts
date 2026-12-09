// The email to the coordinators about a new enquiry, over the real migrations. Placeholder
// people only; the mail API is a fake fetch, so nothing is ever sent.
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
const LIVE = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	PUBLIC_ORIGIN: 'https://hub.example.org'
};
const sam = { name: 'Sam', contact: 'sam@example.com', job: 'photo' as const };

const addLead = () => {
	db.raw
		.prepare(
			`INSERT INTO team_members (subject, kind, team, level, granted_by, granted_at) VALUES ('lead@example.org', 'email', 'creative', 'lead', 'test', '2026-11-01')`
		)
		.run();
};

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
	const ok = () =>
		vi.fn(async (_u: RequestInfo | URL, _i?: RequestInit) => new Response('{"id":"x"}'));
	const bad = () => vi.fn(async () => new Response('{}', { status: 500 }));

	it('emails the picked team lead and records "sent"', async () => {
		addLead();
		const saved = await store();
		const f = ok();
		expect(await notifyCoordinators(db, LIVE, saved, NOW, f)).toBe('sent');
		expect(f).toHaveBeenCalledTimes(1);
		expect(JSON.parse(f.mock.calls[0][1]!.body as string).to).toEqual(['lead@example.org']);
		const row = (await listEnquiries(db))[0];
		expect(row.notify).toBe('sent');
		expect(row.notifyAt).toMatch(/^\d{4}-\d\d-\d\dT/);
	});

	it('records "failed" when the sender refuses, or there is nobody to email', async () => {
		const saved = await store();
		expect(await notifyCoordinators(db, LIVE, saved, NOW, ok())).toBe('failed');
		addLead();
		expect(await notifyCoordinators(db, LIVE, saved, NOW, bad())).toBe('failed');
		expect((await listEnquiries(db))[0].notify).toBe('failed');
	});

	it('never throws: an unreachable sender is "failed"', async () => {
		addLead();
		const saved = await store();
		const boom = vi.fn(async () => {
			throw new Error('network down');
		});
		expect(await notifyCoordinators(db, LIVE, saved, NOW, boom as unknown as typeof fetch)).toBe(
			'failed'
		);
	});

	it('does not put the name or contact in the log', async () => {
		addLead();
		const saved = await store();
		await notifyCoordinators(db, LIVE, saved, NOW, bad());
		const logged = vi.mocked(console.error).mock.calls.flat().join(' ');
		expect(logged).toContain('enquiry');
		expect(logged).not.toContain('sam@example.com');
		expect(logged).not.toContain('Sam');
	});

	it('in test mode the mail goes to the test address only', async () => {
		addLead();
		const saved = await store();
		const f = ok();
		await notifyCoordinators(db, { ...LIVE, MAIL_TEST_TO: 'tester@example.org' }, saved, NOW, f);
		expect(JSON.parse(f.mock.calls[0][1]!.body as string).to).toEqual(['tester@example.org']);
	});

	it('with no sender sends nothing and records nothing', async () => {
		addLead();
		const saved = await store();
		const f = ok();
		expect(await notifyCoordinators(db, {}, saved, NOW, f)).toBe('skipped');
		expect(f).not.toHaveBeenCalled();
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
	const failing = () => vi.fn(async () => new Response('{}', { status: 500 }));
	const working = () => vi.fn(async () => new Response('{"id":"x"}'));

	it('tries a failed row again from the pull, and stops once it goes', async () => {
		addLead();
		const saved = await store();
		await notifyCoordinators(db, LIVE, saved, NOW, failing());
		expect(row(saved.id)).toEqual({ notify: 'failed', notify_tries: 0 });
		const ok = working();
		// Too soon after the last try: nothing.
		expect(await retryEnquiryEmails(db, LIVE, later(5), ok)).toBe(0);
		expect(await retryEnquiryEmails(db, LIVE, later(20), ok)).toBe(1);
		expect(row(saved.id)).toEqual({ notify: 'sent', notify_tries: 1 });
		expect(ok).toHaveBeenCalledTimes(1);
		// Sent rows are never emailed again.
		expect(await retryEnquiryEmails(db, LIVE, later(120), ok)).toBe(0);
		expect(ok).toHaveBeenCalledTimes(1);
	});

	it('gives up after three retries, and leaves "Email not sent" for a leader', async () => {
		addLead();
		const saved = await store();
		await notifyCoordinators(db, LIVE, saved, NOW, failing());
		const count = failing();
		for (let i = 1; i <= 6; i++) await retryEnquiryEmails(db, LIVE, later(i * 20), count);
		expect(count).toHaveBeenCalledTimes(RETRY_TRIES);
		expect(row(saved.id)).toEqual({ notify: 'failed', notify_tries: RETRY_TRIES });
	});

	it('never touches a row that was never tried, or an old one', async () => {
		addLead();
		const fresh = await store();
		const old = await store({ ...sam, contact: 'old@example.com' }, 'h9', later(-3 * 24 * 60));
		await notifyCoordinators(db, LIVE, old, later(-3 * 24 * 60), failing());
		const count = working();
		expect(await retryEnquiryEmails(db, LIVE, later(30), count)).toBe(0);
		expect(count).not.toHaveBeenCalled();
		expect(row(fresh.id).notify).toBeNull();
	});

	it('two pulls at once email once (the claim names the count it read)', async () => {
		addLead();
		const saved = await store();
		await notifyCoordinators(db, LIVE, saved, NOW, failing());
		const slow = vi.fn(async () => {
			await new Promise((r) => setTimeout(r, 5));
			return new Response('{"id":"x"}');
		});
		await Promise.all([
			retryEnquiryEmails(db, LIVE, later(20), slow),
			retryEnquiryEmails(db, LIVE, later(20), slow)
		]);
		expect(slow).toHaveBeenCalledTimes(1);
	});

	it('does nothing with no sender and never throws', async () => {
		expect(await retryEnquiryEmails(db, {}, NOW)).toBe(0);
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await retryEnquiryEmails(broken, LIVE, NOW)).toBe(0);
	});
});
