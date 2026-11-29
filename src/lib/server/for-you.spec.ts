// "For you" over the real migrations (node:sqlite) and the fixture rota (placeholder names):
// each kind is read only with its capability, the cursor only moves forward, and "Your
// Sundays changed" stores and compares the person's own part, never anyone else's name.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { createAnnouncement } from './announcements';
import { publish, saveDraft } from './documents';
import { claimShoot, createShoot } from './shoots';
import { loadXp, markXpSeen } from './xp';
import {
	FOR_YOU_SOURCES,
	forYou,
	forYouCount,
	myPart,
	openForYou,
	partWords,
	readSeen,
	sundayChanges
} from './for-you';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const viewer = (rota: string, roles: AnyRole[], now = new Date().toISOString()) => ({
	rota,
	roles,
	today: TODAY,
	now
});

async function ask(id: string, asked: string, at: string, row = '2026-11-29', slot = 'tradCamera') {
	await db
		.prepare(
			`INSERT INTO slot_requests (id, service_id, slot, asked, asked_by, asked_at, expires_at)
			 VALUES (?, ?, ?, ?, 'Sam', ?, '2099-01-01T00:00:00.000Z')`
		)
		.bind(id, row, slot, asked, at)
		.run();
}

async function offer(id: string, status: string, decidedAt: string | null) {
	await db
		.prepare(
			`INSERT INTO slot_offers (id, service_id, slot, person, created_at, status, decided_at, decided_by)
			 VALUES (?, '2026-11-29', 'tradCamera', 'Pat', '2026-11-20T10:00:00.000Z', ?, ?, 'Sam')`
		)
		.bind(id, status, decidedAt)
		.run();
}

async function news(title: string) {
	const made = await createAnnouncement(db, title, 'Sam');
	if (!made.ok) throw new Error(made.problem);
	await saveDraft(
		db,
		made.doc.id,
		{ title, body: 'Placeholder.', meta: { audience: 'all', pinUntil: null } },
		'Sam'
	);
	await publish(db, made.doc.id, 'Sam');
}

describe('the pieces', () => {
	it('words a part and finds only real changes inside the old window', () => {
		expect(myPart(['tradSound'], { standby: false, learning: false, away: false })).toBe(
			'tradSound'
		);
		expect(partWords('tradSound+contPro')).toBe(
			'Sound, Traditional and ProPresenter, Contemporary'
		);
		expect(partWords('standby')).toBe('standing by');
		const before = { '2026-11-22': 'tradSound', '2026-12-06': 'standby', '2026-11-15': 'contPro' };
		const now = { '2026-11-22': 'contSound', '2026-12-20': 'learning', '2027-03-01': 'tradPro' };
		expect(sundayChanges(before, '2027-01-10', now, TODAY)).toEqual([
			{ id: '2026-11-22', before: 'tradSound', after: 'contSound' },
			{ id: '2026-12-06', before: 'standby', after: '' },
			{ id: '2026-12-20', before: '', after: 'learning' }
		]);
	});
});

describe('forYou', () => {
	it('gives a volunteer their own ask, offers and news, newest first, never coordinator kinds', async () => {
		await ask('r1', 'Pat', '2026-11-20T12:00:00.000Z');
		await ask('r2', 'Jordan', '2026-11-20T13:00:00.000Z', '2026-12-06', 'tradPro');
		await offer('o1', 'accepted', new Date().toISOString());
		await db
			.prepare(
				`INSERT INTO enquiries (created_at, name, contact, job, ip_hash) VALUES ('2026-11-20', 'Visitor', 'v@example.com', 'sound', 'x')`
			)
			.run();
		await news('Placeholder news');
		const { items, unread } = await forYou(db, viewer('Pat', ['volunteer']));
		const kinds = items.map((i) => i.kind);
		expect(kinds).toContain('ask');
		expect(kinds).toContain('offer');
		expect(kinds).toContain('news');
		expect(kinds).not.toContain('enquiry');
		expect(kinds).not.toContain('open-ask');
		// Only Pat's own ask.
		expect(items.filter((i) => i.kind === 'ask')).toHaveLength(1);
		expect(JSON.stringify(items)).not.toMatch(/Jordan|@example\.com/);
		expect(unread).toBe(items.length);
		const ats = items.map((i) => i.at);
		expect([...ats].sort().reverse()).toEqual(ats);
	});

	it('gives a coordinator new enquiries (no name or contact), open offers and unanswered asks', async () => {
		await ask('r2', 'Jordan', '2026-11-20T13:00:00.000Z', '2026-12-06', 'tradPro');
		await offer('o2', 'open', null);
		await db
			.prepare(
				`INSERT INTO enquiries (created_at, name, contact, job, ip_hash) VALUES ('2026-11-20', 'Visitor', 'v@example.com', 'sound', 'x')`
			)
			.run();
		const { items } = await forYou(db, viewer('Sam', ['coordinator']));
		const kinds = new Set(items.map((i) => i.kind));
		expect(kinds.has('enquiry')).toBe(true);
		expect(kinds.has('open-offer')).toBe(true);
		expect(kinds.has('open-ask')).toBe(true);
		const all = JSON.stringify(items);
		expect(all).not.toMatch(/Visitor|@example\.com/);
		expect(all).toContain('Jordan has not answered yet');
	});

	it('names a capability for every kind', () => {
		for (const s of FOR_YOU_SOURCES) expect(s.cap).toBeTruthy();
		expect(FOR_YOU_SOURCES.find((s) => s.kind === 'enquiry')!.cap).toBe('enquiries.read');
	});
});

// The game layer's own items (a level or badge not yet shown) are tested below; the cursor
// tests start with them already seen so they count only what they are about.
async function seeGame(rota: string) {
	const p = await loadXp({}, db, { person: rota, rota, roles: ['volunteer'], today: TODAY });
	await markXpSeen(db, rota, p.level.def.level, p.earned);
}

describe('the cursor', () => {
	it('stores a baseline on first count, then marks seen on opening, forward only', async () => {
		await seeGame('Pat');
		await ask('r1', 'Pat', '2026-11-20T12:00:00.000Z');
		expect(await forYouCount(db, viewer('Pat', ['volunteer']))).toBe(1);
		const base = await readSeen(db, 'Pat');
		expect(base?.seenAt).toBe('');
		expect(base?.sundays['2026-11-22']).toBe('tradSound');
		// Only Pat's own part is stored: no other name.
		expect(JSON.stringify(base)).not.toMatch(/Morgan|Robin|Jordan|Lee/);

		const opened = await openForYou(db, viewer('Pat', ['volunteer'], '2026-11-21T10:00:00.000Z'));
		expect(opened.items.find((i) => i.kind === 'ask')?.unread).toBe(true);
		expect(await forYouCount(db, viewer('Pat', ['volunteer']))).toBe(0);
		// An older "now" never moves the cursor back.
		await openForYou(db, viewer('Pat', ['volunteer'], '2026-11-01T00:00:00.000Z'));
		expect((await readSeen(db, 'Pat'))?.seenAt).toBe('2026-11-21T10:00:00.000Z');
	});

	it('tells the person once when their Sundays change in the Sheet', async () => {
		await seeGame('Pat');
		await openForYou(db, viewer('Pat', ['volunteer'], '2026-11-21T10:00:00.000Z'));
		const snap = structuredClone(fixture) as Snapshot;
		const row = snap.services.find((s) => s.id === '2026-11-22')!;
		(row.slots as Record<string, string>).tradSound = 'Jordan';
		(row.slots as Record<string, string>).contPro = 'Pat';
		await upsertSnapshot(db, snap);
		expect(await forYouCount(db, viewer('Pat', ['volunteer']))).toBe(1);
		const { items } = await openForYou(db, viewer('Pat', ['volunteer']));
		const change = items.find((i) => i.kind === 'sunday')!;
		expect(change.title).toContain('now ProPresenter, Contemporary');
		expect(change.detail).toBe('Was Sound, Traditional.');
		expect(JSON.stringify(change)).not.toContain('Jordan');
		expect(
			(await forYou(db, viewer('Pat', ['volunteer']))).items.some((i) => i.kind === 'sunday')
		).toBe(false);
	});
});

describe('new shoots', () => {
	async function shoot(title: string, date: string, needs = 2) {
		const r = await createShoot(
			db,
			{ title, date, start: '16:30', place: '', kind: 'photo', needs, brief: '' },
			'Jordan',
			new Date('2026-11-22T10:00:00Z')
		);
		if (!r.ok) throw new Error(r.problem);
		return r.shoot;
	}

	it('tells a team member about an open shoot with a spot, until they take one', async () => {
		const s = await shoot('Advent concert', '2026-12-06');
		await shoot('Old shoot', '2026-11-01');
		const list = await forYou(db, viewer('Pat', ['volunteer']));
		const item = list.items.find((i) => i.kind === 'shoot')!;
		expect(item.title).toBe('New shoot: Advent concert');
		expect(item.detail).toContain('2 spots left');
		expect(item.href).toBe('/my/shoots');
		expect(list.items.filter((i) => i.kind === 'shoot')).toHaveLength(1);
		await claimShoot(db, s.id, 'Pat', null, TODAY);
		expect(
			(await forYou(db, viewer('Pat', ['volunteer']))).items.some((i) => i.kind === 'shoot')
		).toBe(false);
	});

	it('stops listing a full shoot, and never to someone without the capability', async () => {
		const s = await shoot('Choir day', '2026-12-13', 1);
		await claimShoot(db, s.id, 'Sam', null, TODAY);
		expect(
			(await forYou(db, viewer('Pat', ['volunteer']))).items.some((i) => i.kind === 'shoot')
		).toBe(false);
		await shoot('Another', '2026-12-20');
		const staff = await forYou(db, viewer('Pat', ['viewer']));
		expect(staff.items.some((i) => i.kind === 'shoot')).toBe(false);
		expect(FOR_YOU_SOURCES.find((x) => x.kind === 'shoot')?.cap).toBe('shoots.read');
	});
});

describe('the game layer items', () => {
	it('tells a person about a level or badge they have not been shown, until they have', async () => {
		const list = await forYou(db, viewer('Pat', ['volunteer']));
		const kinds = list.items.map((i) => i.kind);
		expect(kinds).toContain('level');
		expect(kinds).toContain('badge');
		expect(list.items.find((i) => i.kind === 'level')?.href).toBe('/my/learn/progress');
		await seeGame('Pat');
		const after = await forYou(db, viewer('Pat', ['volunteer']));
		expect(after.items.some((i) => i.kind === 'level' || i.kind === 'badge')).toBe(false);
	});

	it('is for people with Sundays only, and only ever their own', async () => {
		const staff = await forYou(db, viewer('Pat', ['viewer']));
		expect(staff.items.some((i) => i.kind === 'level' || i.kind === 'badge')).toBe(false);
		expect(FOR_YOU_SOURCES.find((x) => x.kind === 'level')?.cap).toBe('team.enter');
		await seeGame('Pat');
		const other = await forYou(db, viewer('Sam', ['volunteer']));
		expect(JSON.stringify(other.items)).not.toContain('Pat');
	});
});
