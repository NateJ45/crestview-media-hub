// "Email my leader" (docs/REFERENCE.md "Email my leader"), over the real migrations: who a note goes
// to, what the form is told, once for two presses, the daily cap. Placeholder names and addresses.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import { rolesOf } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { runHousekeeping } from './av-housekeeping';
import { loadCatalog } from './catalog';
import { memoryD1 } from './d1-sqlite.testutil';
import { NOTE_WORDS, noteForm, noteMail, sendNote } from './leader-note';
import { seedRota } from './rota-seed.testutil';
import { SELF_LIMITS } from './self-limits';
import { refreshMirror } from './sync';

const env = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	PUBLIC_ORIGIN: 'https://example.org'
};
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sam = { key: 'Sam', name: 'Sam', roles: rolesOf('volunteer') };

type Sent = { to: string[]; reply_to?: string[]; subject: string; text: string; html: string };
let db: ReturnType<typeof memoryD1>;
let sent: Sent[];
let status: number;
let date: string;
const deps = {
	fetch: (async (_url: unknown, init: RequestInit) => {
		if (status === 200) sent.push(JSON.parse(String(init.body)) as Sent);
		return new Response(JSON.stringify({ id: 'x' }), { status });
	}) as unknown as typeof fetch
};
const person = (rota: string, email: string) =>
	db.raw.prepare(`UPDATE people SET email = ? WHERE rota = ?`).run(email, rota);
const send = (over: Partial<{ id: string; about: string; words: string }> = {}, who = sam) =>
	sendNote(
		db,
		env,
		who,
		{ id: uuid(1), about: `${date}|av`, words: 'Could I swap this one?', ...over },
		deps
	);

/** Leaders by name, and an address for the people these tests use. */
async function seed(coordinators: string) {
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.setup.coordinators = coordinators;
	for (const p of snap.people)
		if (['Sam', 'Pat', 'Jordan'].includes(p.rota)) {
			p.email = `${p.rota.toLowerCase()}@example.org`;
			p.guardian = '';
		}
	await seedRota(db, snap);
}

beforeEach(async () => {
	db = memoryD1();
	sent = [];
	status = 200;
	await seed('Pat and Jordan');
	await runHousekeeping(db);
	await loadCatalog(db);
	const row = db.raw
		.prepare(
			`SELECT service_id AS id, date FROM av_sundays WHERE special = 0 AND archived_at IS NULL
			 AND date > date('now', '+2 day') ORDER BY date LIMIT 1`
		)
		.get() as { id: string; date: string };
	date = row.date;
	const put = db.raw.prepare(
		`INSERT INTO assignments (service_id, slot, person, changed_at, changed_by)
		 VALUES (?, ?, ?, '2026-11-01T10:00:00.000Z', 'Pat')
		 ON CONFLICT (service_id, slot) DO UPDATE SET person = excluded.person`
	);
	put.run(row.id, 'tradSound', 'Sam');
	put.run(row.id, 'photo', 'Sam');
	db.raw.prepare(`UPDATE av_sundays SET away = '' WHERE service_id = ?`).run(row.id);
	await refreshMirror({ DB: db } as never, { who: 'test', force: true });
});

describe('the form', () => {
	it('says who it goes to by first name and role, and never an address', async () => {
		const f = await noteForm(db, env, sam);
		const av = f.about.find((a) => a.key === `${date}|av`);
		expect(av?.leaders).toEqual([
			{ name: 'Jordan', role: 'AV leader' },
			{ name: 'Pat', role: 'AV leader' }
		]);
		expect(av?.what).toContain('Sound, Traditional');
		expect(JSON.stringify(f)).not.toContain('@');
	});

	it('offers Creative only while someone leads it, and then only them', async () => {
		const creative = async () =>
			(await noteForm(db, env, sam)).about.find((a) => a.key === `${date}|creative`);
		expect(await creative()).toBeUndefined();
		person('Casey', 'casey@example.org');
		db.raw
			.prepare(
				`INSERT INTO team_members (team, subject, kind, level, granted_by, granted_at)
				 VALUES ('creative', 'Casey', 'rota', 'lead', 'Pat', '2026-12-01')`
			)
			.run();
		expect((await creative())?.leaders).toEqual([{ name: 'Casey', role: 'Creative leader' }]);
		db.raw.prepare(`UPDATE team_members SET revoked_at = '2026-12-02'`).run();
		expect(await creative()).toBeUndefined();
	});

	it('is off in words with no sender, when leaders switch it off, or with no address', async () => {
		expect((await noteForm(db, {}, sam)).off).toBe(NOTE_WORDS.off);
		db.raw.prepare(`UPDATE people SET email = '' WHERE rota = 'Sam'`).run();
		expect((await noteForm(db, env, sam)).off).toBe(NOTE_WORDS.noAddress);
	});
});

describe('sending', () => {
	it('sends one email to each leader of that team, with replies to the writer', async () => {
		const r = await send();
		expect(r).toEqual({ ok: true, message: 'Sent to Jordan and Pat.' });
		expect(sent.map((m) => m.to)).toEqual([['jordan@example.org'], ['pat@example.org']]);
		for (const m of sent) {
			expect(m.reply_to).toEqual(['sam@example.org']);
			expect(m.subject).toContain('A note from Sam Example about');
			expect(m.text).toContain('Could I swap this one?');
		}
	});

	it('sends once for two presses, at the same moment or later', async () => {
		await Promise.all([send(), send()]);
		expect(sent).toHaveLength(2);
		expect(await send()).toEqual({ ok: true, message: NOTE_WORDS.already });
		expect(sent).toHaveLength(2);
	});

	it('keeps no words and no address', async () => {
		await send({ words: 'A very private thing' });
		const kept = ['leader_notes', 'audit'].map((t) =>
			JSON.stringify(db.raw.prepare(`SELECT * FROM ${t}`).all())
		);
		for (const k of kept) {
			expect(k).not.toContain('very private');
			expect(k).not.toContain('pat@example.org');
		}
	});

	it('refuses a date or team they are not on, an empty note and a long one', async () => {
		expect((await send({ about: `${date}|worship` })).message).toBe(NOTE_WORDS.notOn);
		expect((await send({ about: '2031-01-05|av' })).message).toBe(NOTE_WORDS.notOn);
		expect((await send({ words: '  ' })).message).toBe(NOTE_WORDS.empty);
		expect((await send({ words: 'a'.repeat(1001) })).message).toBe(NOTE_WORDS.long);
		expect(sent).toHaveLength(0);
	});

	it('can be tried again after the mail service fails, and stops at the daily limit', async () => {
		status = 500;
		expect((await send()).message).toBe(NOTE_WORDS.failed);
		status = 200;
		expect((await send()).ok).toBe(true);
		for (let n = 2; n < SELF_LIMITS.leaderNote; n++)
			expect((await send({ id: uuid(n) })).ok, String(n)).toBe(true);
		const before = sent.length;
		expect(await send({ id: uuid(99) })).toEqual({ ok: false, message: NOTE_WORDS.cap });
		expect(sent).toHaveLength(before);
	});

	it('never writes to the person themselves when they lead the team', async () => {
		person('Pat', 'sam@example.org');
		await send();
		expect(sent.map((m) => m.to)).toEqual([['jordan@example.org']]);
	});

	it('says so when replies go to a parent or guardian', () => {
		const m = noteMail('https://example.org', {
			name: 'Riley',
			date: '2027-03-07',
			what: 'Camera',
			words: 'Hello',
			team: 'AV',
			guardian: true
		});
		expect(m.text).toContain("It goes to Riley's parent or guardian.");
		expect(m.unsubscribe).toBeUndefined();
	});
});
