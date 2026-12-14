// Leader email holds: a leader turns an email off for someone, it wins over the person's own
// choice, a guest added by address is held after they sign in, sign-in emails are never held, and
// nothing is deleted. Placeholder names; example.org; fake fetch only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_ALL, holdKindsFor, holdState } from '#lib/email-holds.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	allHolds,
	holdKeys,
	holdPersonOf,
	holdsByRow,
	holdsOf,
	isHeld,
	setHold
} from './email-holds';
import { setChoice, stoppedFor } from './mail-optout';
import { sendToMember, startRun, type MemberMailEnv } from './member-mail';

const ENV = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org'
} as MemberMailEnv;
const NOW = new Date('2026-12-14T15:00:00Z');

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
beforeEach(() => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES ('u1', 'Riley', 'riley@example.org', 1, '2026-11-01', '2026-11-01')`
		)
		.run();
});

const send = async (person: string, setting: 'band' | 'news' | null, ref = 'r1') => {
	const run = await startRun(db, ENV, NOW, { fetch: fetcher as unknown as typeof fetch });
	return sendToMember(run!, {
		kind: 'band-week',
		ref,
		person,
		setting,
		digest: { title: 't', line: 'l', path: '/p' },
		build: () => ({ subject: 's', text: 't', html: '<p>t</p>' })
	});
};

describe('the store', () => {
	it('holds and lifts one kind, keeping the row', async () => {
		await setHold(db, 'Sam', 'band', true, 'Leslie', NOW);
		expect(await isHeld(db, ['sam'], 'band')).toBe(true);
		expect(await isHeld(db, ['sam'], 'news')).toBe(false);
		await setHold(db, 'Sam', 'band', false, 'Leslie', NOW);
		expect(await isHeld(db, ['sam'], 'band')).toBe(false);
		expect(db.raw.prepare(`SELECT * FROM email_holds`).all()).toHaveLength(1);
		const audits = db.raw.prepare(`SELECT action FROM audit ORDER BY rowid`).all();
		expect(audits.map((a) => (a as { action: string }).action)).toEqual([
			'email-hold',
			'email-hold-lifted'
		]);
	});
	it('"all" holds every kind, and joins the stopped list of each send run', async () => {
		await setHold(db, 'riley@example.org', HOLD_ALL, true, 'Leslie', NOW);
		expect(await isHeld(db, ['riley@example.org'], 'choir')).toBe(true);
		expect([...(await stoppedFor(db, 'sunday'))]).toEqual(['riley@example.org']);
		expect([...(await holdsOf(db, ['riley@example.org']))]).toEqual([HOLD_ALL]);
		expect((await allHolds(db)).get('riley@example.org')).toEqual([HOLD_ALL]);
	});
	it('checks a guest by key and by the address they were added with', async () => {
		expect(await holdKeys(db, 'guest:u1')).toEqual(['guest:u1', 'riley@example.org']);
		expect(await holdKeys(db, 'Sam')).toEqual(['sam']);
	});
});

describe('sending', () => {
	it('a hold wins over the person turning the email back on', async () => {
		await setHold(db, 'riley@example.org', 'band', true, 'Leslie', NOW);
		await setChoice(db, 'guest:u1', 'band', 'instant');
		expect(await send('guest:u1', 'band')).toBe('off');
		expect(fetcher).not.toHaveBeenCalled();
	});
	it('"all" stops every email with a setting, never a sign-in or other essential one', async () => {
		await setHold(db, 'riley@example.org', HOLD_ALL, true, 'Leslie', NOW);
		expect(await send('guest:u1', 'news')).toBe('off');
		expect(await send('guest:u1', null, 'r2')).toBe('sent');
		expect(fetcher).toHaveBeenCalledTimes(1);
	});
	it('a lifted hold sends again', async () => {
		await setHold(db, 'riley@example.org', HOLD_ALL, true, 'Leslie', NOW);
		await setHold(db, 'riley@example.org', HOLD_ALL, false, 'Leslie', NOW);
		expect(await send('guest:u1', 'band')).toBe('sent');
	});
});

describe('the screens', () => {
	it('maps a screen row (or a lead opaque key) to its person', () => {
		expect(holdPersonOf('rota:sam example')).toBe('sam example');
		expect(holdPersonOf('email:Riley@Example.org')).toBe('riley@example.org');
		expect(holdPersonOf('person-1')).toBeNull();
		const holds = new Map([['riley@example.org', [HOLD_ALL as typeof HOLD_ALL]]]);
		const refs = new Map([['person-1', 'email:riley@example.org']]);
		expect(holdsByRow([{ key: 'person-1' }, { key: 'person-2' }], holds, refs)).toEqual({
			'person-1': [HOLD_ALL]
		});
	});
	it('a worship lead sees worship emails only; an admin sees every kind', () => {
		const worship = holdKindsFor(['worship'], false);
		expect(worship).toContain('band');
		expect(worship).toContain('choir');
		expect(worship).not.toContain('sunday');
		expect(worship).not.toContain('leaders');
		expect(holdKindsFor([], true)).toContain('leaders');
		expect(holdState([])).toBe('');
		expect(holdState(['band'])).toBe('some');
		expect(holdState(['band', HOLD_ALL])).toBe('all');
	});
});
