// The mail service's free plan is 100 emails a day: sendMail counts every API send per day and
// stops short of it, keeping the last ten for sign-in codes. Fake fetch, placeholder addresses.
import { describe, expect, it, vi } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { DAY_LIMIT, SIGNIN_RESERVE, reserveSend, sendMail, type MailEnv } from './mail';

const mail = { to: 'pat@example.org', subject: 'Hello', text: 'Words', html: '<p>Words</p>' };
const api = (db: D1Database): MailEnv => ({
	SHEET_SECRET: 'a'.repeat(64),
	DB: db,
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>'
});
const okFetch = () => vi.fn(async () => new Response('{"id":"x"}'));
const count = async (db: D1Database, day: string) =>
	(await db.prepare('SELECT n FROM mail_sends WHERE day = ?').bind(day).first<{ n: number }>())?.n;

describe('daily send cap', () => {
	it('lets other mail use all but the sign-in reserve, then refuses without calling out', async () => {
		const db = memoryD1();
		const env = api(db);
		const fetch = okFetch();
		for (let i = 0; i < DAY_LIMIT - SIGNIN_RESERVE; i++)
			expect((await sendMail(env, { ...mail, tag: 'week' }, { fetch })).ok).toBe(true);
		expect(await sendMail(env, { ...mail, tag: 'week' }, { fetch })).toEqual({
			ok: false,
			reason: 'limited'
		});
		expect(fetch).toHaveBeenCalledTimes(DAY_LIMIT - SIGNIN_RESERVE);
	});
	it('keeps the last ten for sign-in, and stops sign-in at the hundred', async () => {
		const db = memoryD1();
		const env = api(db);
		const fetch = okFetch();
		for (let i = 0; i < DAY_LIMIT - SIGNIN_RESERVE; i++) await reserveSend(env, 'week');
		for (let i = 0; i < SIGNIN_RESERVE; i++)
			expect((await sendMail(env, { ...mail, tag: 'sign-in' }, { fetch })).ok).toBe(true);
		expect((await sendMail(env, { ...mail, tag: 'sign-in' }, { fetch })).ok).toBe(false);
		expect(fetch).toHaveBeenCalledTimes(SIGNIN_RESERVE);
	});
	it('counts each day on its own', async () => {
		const db = memoryD1();
		const env = api(db);
		for (let i = 0; i < DAY_LIMIT - SIGNIN_RESERVE; i++)
			await reserveSend(env, 'week', new Date('2026-12-09T23:59:00Z'));
		expect(await reserveSend(env, 'week', new Date('2026-12-09T23:59:30Z'))).toBe(false);
		expect(await reserveSend(env, 'week', new Date('2026-12-10T00:00:30Z'))).toBe(true);
		expect(await count(db, '2026-12-10')).toBe(1);
	});
	it('counts a send the service then refuses (it still used a place), and nothing for the relay', async () => {
		const db = memoryD1();
		const fetch = vi.fn(async () => new Response('no', { status: 500 }));
		await sendMail(api(db), { ...mail, tag: 'week' }, { fetch });
		expect(await count(db, new Date().toISOString().slice(0, 10))).toBe(1);
	});
	it('lets mail through when there is no database to count in', async () => {
		const { DB: _db, ...env } = api(memoryD1());
		expect((await sendMail(env, mail, { fetch: okFetch() })).ok).toBe(true);
	});
	it('never stores who or what: a day and a number', async () => {
		const db = memoryD1();
		await sendMail(api(db), { ...mail, tag: 'week' }, { fetch: okFetch() });
		const cols = await db.prepare('PRAGMA table_info(mail_sends)').all<{ name: string }>();
		expect(cols.results.map((c) => c.name)).toEqual(['day', 'n']);
	});
});
