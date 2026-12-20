// "For you" (the notification centre) over the real migrations (node:sqlite) and the fixture
// rota (placeholder names): each kind is read only with its capability, the badge counts what
// the rule says, read state only moves forward, settings hide only the quieter things, and
// nobody sees another person's own items.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { badgeFor, defaultPrefs, KIND_META, noticeLink, withFrom } from '#lib/notices.js';
import { myPart, partWords } from '#lib/part-words.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { createAnnouncement } from './announcements';
import { publish, saveDraft } from './documents';
import { markNewsSent } from './news-send';
import { claimShoot, createShoot } from './shoots';
import { loadXp, markXpSeen } from './xp';
import { answerMeeting, createMeeting } from './meetings';
import { assignPlace, placesGivenTo, saveEvent } from './events';
import {
	FOR_YOU_SOURCES,
	forYou,
	formLinks,
	markAllRead,
	markRead,
	noticePrefs,
	readSeen,
	saveNoticePrefs,
	type ForYouViewer
} from './for-you';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

const viewer = (
	rota: string,
	roles: AnyRole[],
	now = new Date().toISOString(),
	extra: Partial<ForYouViewer> = {}
): ForYouViewer => ({ rota, roles, today: TODAY, now, ...extra });
const pat = (now?: string) => viewer('Pat', ['volunteer'], now);
const kindsOf = async (v: ForYouViewer) => (await forYou(db, v)).items.map((i) => i.kind);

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

async function enquiry(notify: string | null = null) {
	await db
		.prepare(
			`INSERT INTO enquiries (created_at, name, contact, job, ip_hash, notify)
			 VALUES ('2026-11-20', 'Visitor', 'v@example.com', 'sound', 'x', ?)`
		)
		.bind(notify)
		.run();
}

async function news(title: string, audience = 'all') {
	const made = await createAnnouncement(db, title, 'Sam');
	if (!made.ok) throw new Error(made.problem);
	await saveDraft(
		db,
		made.doc.id,
		{ title, body: 'Placeholder.', meta: { audience, pinUntil: null } },
		'Sam'
	);
	await publish(db, made.doc.id, 'Sam');
	return made.doc.slug;
}

async function meeting(title: string, audience = 'all', date = '2026-11-28') {
	const made = await createMeeting(db, title, 'Sam');
	if (!made.ok) throw new Error(made.problem);
	await saveDraft(
		db,
		made.doc.id,
		{
			title,
			body: 'Bring **headphones**.',
			meta: { date, start: '18:30', end: '20:00', place: 'Room 1', audience }
		},
		'Sam'
	);
	await publish(db, made.doc.id, 'Sam');
	return made.doc.slug;
}

describe('the pieces', () => {
	it("words only the person's own part", () => {
		expect(myPart(['tradSound'], { standby: false, learning: false, away: false })).toBe(
			'tradSound'
		);
		// The earlier service of that date first, whatever order the stored part is in.
		expect(partWords('tradSound+contPro', '2026-12-20')).toBe(
			'ProPresenter, Contemporary and Sound, Traditional'
		);
		expect(partWords('standby', '2026-12-20')).toBe('standing by');
	});

	it('builds the one deep link and marks an own page as reached from a notice', () => {
		expect(noticeLink('meeting:ab c', 'https://hub.example')).toBe(
			'https://hub.example/my/for-you?item=meeting%3Aab%20c'
		);
		expect(withFrom('/my/news#abc')).toBe('/my/news?from=notice#abc');
		expect(withFrom('/admin/schedule?x=1')).toBe('/admin/schedule?x=1&from=notice');
		expect(withFrom('https://example.org/f')).toBe('https://example.org/f');
	});

	it('counts needs-an-answer and unread heads-ups, never FYI', () => {
		expect(
			badgeFor([
				{ priority: 'answer', unread: false },
				{ priority: 'heads', unread: true },
				{ priority: 'heads', unread: false },
				{ priority: 'fyi', unread: true }
			])
		).toBe(2);
	});

	it('declares a capability and how to draw every kind, and never mutes an answer', () => {
		// One game-layer source (`level`) yields both the level and the badge kind; the nudge source
		// shares the `confirm` and `band-seat` kinds, so a kind may be drawn by more than one source.
		const kinds = [...new Set([...FOR_YOU_SOURCES.map((s) => s.kind), 'badge'])].sort();
		expect(kinds).toEqual(Object.keys(KIND_META).sort());
		for (const s of FOR_YOU_SOURCES) expect(s.cap).toBeTruthy();
		for (const m of Object.values(KIND_META)) {
			expect(m.icon && m.tone && m.word && m.group).toBeTruthy();
			expect(m.mutable).toBe(m.priority !== 'answer');
		}
		expect(FOR_YOU_SOURCES.find((s) => s.kind === 'enquiry')!.cap).toBe('enquiries.read');
	});
});

describe('forYou', () => {
	it('carries a post sent with the phone tick as news-push for three days, and every other post as news', async () => {
		const sent = await news('Sent placeholder');
		await news('Hub only placeholder');
		await markNewsSent(db, { slug: sent, by: 'Sam', recipients: 2 }, new Date());
		const { items } = await forYou(db, pat());
		const mine = items.filter((i) => i.kind === 'news' || i.kind === 'news-push');
		expect(mine.map((i) => [i.kind, i.title]).sort()).toEqual([
			['news', 'Hub only placeholder'],
			['news-push', 'Sent placeholder']
		]);
		// A post appears once, as one kind or the other.
		expect(new Set(mine.map((i) => i.title)).size).toBe(2);
		// Four days on it is an ordinary news item again, and is never pushed.
		const later = new Date(Date.now() + 4 * 86_400_000).toISOString();
		const after = (await forYou(db, pat(later))).items.filter(
			(i) => i.kind === 'news' || i.kind === 'news-push'
		);
		expect(after.map((i) => i.kind)).toEqual(['news', 'news']);
	});

	it('does not carry a sent post to someone it is not for', async () => {
		const slug = await news('Band placeholder', 'worship');
		await markNewsSent(db, { slug, by: 'Sam', recipients: 1 }, new Date());
		const kinds = await kindsOf(pat());
		expect(kinds).not.toContain('news-push');
		expect(kinds).not.toContain('news');
	});

	it('gives a volunteer their own ask, offers, Sunday and news, never leader kinds', async () => {
		await ask('r1', 'Pat', '2026-11-20T12:00:00.000Z');
		await ask('r2', 'Jordan', '2026-11-20T13:00:00.000Z', '2026-12-06', 'tradPro');
		await offer('o1', 'accepted', new Date().toISOString());
		await enquiry();
		await news('Placeholder news');
		const { items } = await forYou(db, pat());
		const kinds = items.map((i) => i.kind);
		expect(kinds).toEqual(expect.arrayContaining(['ask', 'offer', 'news', 'confirm']));
		expect(items.filter((i) => i.kind === 'ask')).toHaveLength(1);
		expect(items.find((i) => i.kind === 'ask')!.action).toEqual({
			type: 'cover',
			requestId: 'r1'
		});
		for (const k of ['enquiry', 'open-ask', 'cant', 'open-jobs']) expect(kinds).not.toContain(k);
		expect(JSON.stringify(items)).not.toMatch(/Jordan|@example\.com/);
	});

	it("asks about the next Sunday until they have said they'll be there", async () => {
		const before = (await forYou(db, pat())).items.find((i) => i.kind === 'confirm')!;
		expect(before.priority).toBe('answer');
		expect(before.action).toEqual({ type: 'confirm', serviceId: '2026-11-22' });
		await db
			.prepare(
				`INSERT INTO confirmations (person, service_id, slots, at, via)
				 VALUES ('Pat', '2026-11-22', 'tradSound', '2026-11-21T09:00:00.000Z', 'app')`
			)
			.run();
		const after = (await forYou(db, pat())).items.find((i) => i.kind === 'confirm')!;
		expect(after.priority).toBe('fyi');
		expect(after.action).toBeUndefined();
	});

	it('gives a leader enquiries (no name or contact), failed emails, offers and asks', async () => {
		await ask('r2', 'Jordan', '2026-11-20T13:00:00.000Z', '2026-12-06', 'tradPro');
		await offer('o2', 'open', null);
		await enquiry();
		await enquiry('failed');
		const { items } = await forYou(db, viewer('Sam', ['coordinator']));
		const kinds = items.map((i) => i.kind);
		expect(kinds.filter((k) => k === 'enquiry')).toHaveLength(1);
		expect(kinds.filter((k) => k === 'email-failed')).toHaveLength(1);
		expect(kinds).toEqual(expect.arrayContaining(['open-offer', 'open-ask', 'open-jobs']));
		const all = JSON.stringify(items);
		expect(all).not.toMatch(/Visitor|@example\.com/);
		expect(all).toContain('Jordan has not answered yet');
	});

	describe('a new sign-up, for Creative leaders (2026-12-19)', () => {
		const AFTER = '2026-12-21T15:00:00.000Z';
		const signUp = (jobs: string[], at = AFTER, notify: string | null = null) =>
			db
				.prepare(
					`INSERT INTO enquiries (created_at, name, contact, job, jobs, ip_hash, notify)
					 VALUES (?, 'Visitor', 'v@example.com', ?, ?, 'x', ?)`
				)
				.bind(at, jobs[0], jobs.join(','), notify)
				.run();
		const alerts = async (roles: AnyRole[]) =>
			(await forYou(db, viewer('Sam', roles, '2026-12-22T12:00:00.000Z'))).items.filter(
				(i) => i.kind === 'enquiry'
			);
		const creativeOnly: AnyRole[] = ['volunteer', 'creative:member', 'creative:lead'];

		it('reaches a Creative-only leader for Photo, Video and "Not sure yet" alone, linked to their board', async () => {
			for (const jobs of [['photo'], ['any'], ['sound', 'video'], ['sound'], ['vocals']])
				await signUp(jobs);
			const mine = await alerts(creativeOnly);
			expect(mine.map((i) => i.detail).sort()).toEqual([
				'Interested in: Not sure yet',
				'Interested in: Photos',
				'Interested in: Video'
			]);
			for (const i of mine) {
				expect(i.title).toBe('Someone wants to try a Sunday');
				expect(i.href).toBe('/admin/enquiries?team=creative');
				expect(i.unread).toBe(true);
			}
			expect(JSON.stringify(mine)).not.toMatch(/Visitor|@example\.com/);
		});

		it('says nothing of a sign-up that was already waiting, or one moved on', async () => {
			await signUp(['photo'], '2026-12-19T20:00:00.000Z');
			await signUp(['video']);
			await db.prepare(`UPDATE enquiries SET stage = 'contacted' WHERE job = 'video'`).run();
			expect(await alerts(creativeOnly)).toEqual([]);
		});

		it('is one alert per sign-up for a leader of both, and an AV leader keeps exactly theirs', async () => {
			for (const jobs of [['photo'], ['any'], ['sound'], ['vocals']]) await signUp(jobs);
			const av = await alerts(['volunteer', 'coordinator']);
			const both = await alerts(['volunteer', 'coordinator', 'creative:lead']);
			expect(av.map((i) => i.key).sort()).toEqual(both.map((i) => i.key).sort());
			expect(new Set(both.map((i) => i.key)).size).toBe(both.length);
			expect(both).toHaveLength(3);
			for (const i of av) expect(i.href).toBe('/admin/enquiries');
		});

		it('reaches nobody else, and is never a phone push', async () => {
			await signUp(['photo']);
			for (const roles of [
				['volunteer'],
				['volunteer', 'creative:member'],
				['guest', 'worship:lead'],
				['guest', 'viewer'],
				['guest', 'editor'],
				['guest', 'youth:lead']
			] as AnyRole[][])
				expect(await alerts(roles), roles.join()).toEqual([]);
			expect(KIND_META.enquiry.push).toBeFalsy();
		});
	});

	it('gives nothing to someone without a centre (church staff off the rota)', async () => {
		await news('Placeholder news');
		await enquiry();
		expect((await forYou(db, viewer('Pat', ['guest', 'viewer']))).items).toEqual([]);
	});

	it('gives a worship-only reader news and meetings for them, and nothing from the rota', async () => {
		await news('Band news', 'worship');
		await meeting('Band practice', 'worship');
		await meeting('Sound practice', 'Sound');
		await ask('r1', 'Pat', '2026-11-20T12:00:00.000Z');
		// Their typed name matches a Roster person: it must not borrow that person's anything.
		const guest = viewer('Pat', ['guest', 'worship'], undefined, { key: 'guest:u1' });
		const { items } = await forYou(db, guest);
		expect([...new Set(items.map((i) => i.kind))].sort()).toEqual(['meeting', 'news']);
		expect(items.map((i) => i.title)).not.toContain('Sound practice');
		expect(items.find((i) => i.kind === 'news')!.href).toMatch(/^\/worship-team\/news#/);
	});

	it('offers the forms only when there is somewhere to send the person', async () => {
		const snap = structuredClone(fixture) as Snapshot;
		const me = snap.people.find((p) => p.rota === 'Pat')!;
		me.best = '';
		snap.training = snap.training.map((t) =>
			t.name === me.full
				? { ...t, camera: '', sound: '', pro: '', stream: '', photo: '', video: '' }
				: t
		);
		await upsertSnapshot(db, snap);
		expect(await kindsOf(pat())).not.toContain('checkin');
		expect(await kindsOf(pat())).not.toContain('training');

		const off = viewer('Pat', ['volunteer'], undefined, { forms: formLinks(false) });
		const list = (await forYou(db, off)).items;
		// Off: no check-in notice; the training one still opens the job paths.
		expect(list.map((i) => i.kind)).not.toContain('checkin');
		expect(list.find((i) => i.kind === 'training')!.href).toBe('/my/learn/paths?tell=1');

		const on = viewer('Pat', ['volunteer'], undefined, { forms: formLinks(true) });
		const inApp = (await forYou(db, on)).items;
		expect(inApp.find((i) => i.kind === 'checkin')!.href).toBe('/my/check-in');
		expect(inApp.find((i) => i.kind === 'training')!.href).toBe('/my/learn/paths?tell=1');
	});

	it('does not ask a Creative-only person what they can do once Photo or Video has a mark', async () => {
		const snap = structuredClone(fixture) as Snapshot;
		const me = snap.people.find((p) => p.rota === 'Pat')!;
		const blank = { camera: '', sound: '', pro: '', stream: '', photo: '', video: '' };
		snap.training = snap.training.map((t) =>
			t.name === me.full ? { ...t, ...blank, photo: 'Trained' } : t
		);
		await upsertSnapshot(db, snap);
		const on = viewer('Pat', ['volunteer'], undefined, { forms: formLinks(true) });
		expect((await forYou(db, on)).items.map((i) => i.kind)).not.toContain('training');

		snap.training = snap.training.map((t) =>
			t.name === me.full ? { ...t, ...blank, video: 'Training' } : t
		);
		await upsertSnapshot(db, snap);
		expect((await forYou(db, on)).items.map((i) => i.kind)).not.toContain('training');

		snap.training = snap.training.map((t) => (t.name === me.full ? { ...t, ...blank } : t));
		await upsertSnapshot(db, snap);
		expect((await forYou(db, on)).items.map((i) => i.kind)).toContain('training');
	});

	it('shows a sign-off someone else gave, never one they ticked or one taken back', async () => {
		const add = (id: string, by: string, undone: string | null) =>
			db
				.prepare(
					`INSERT INTO training_progress (id, person, job, step_id, kind, done_at, done_by, undone_at)
					 VALUES (?, 'Pat', 'sound', ?, 'beside', ?, ?, ?)`
				)
				.bind(id, id, new Date().toISOString(), by, undone)
				.run();
		await add('a', 'Sam', null);
		await add('b', 'Pat', null);
		await add('c', 'Sam', new Date().toISOString());
		const items = (await forYou(db, pat())).items.filter((i) => i.kind === 'signedoff');
		expect(items.map((i) => i.key)).toEqual(['signedoff:a']);
	});
});

describe('cover, settled (in the hub only)', () => {
	const decline = (id: string, person: string, row: string, slot: string) =>
		db
			.prepare(
				`INSERT INTO declines (id, service_id, slot, person, at)
				 VALUES (?, ?, ?, ?, '2026-11-20T09:00:00.000Z')`
			)
			.bind(id, row, slot, person)
			.run();
	const closedAsk = (id: string, row: string, slot: string, status: string) =>
		db
			.prepare(
				`INSERT INTO slot_requests
				   (id, service_id, slot, asked, asked_by, asked_at, expires_at, status, answered_at)
				 VALUES (?, ?, ?, 'Pat', 'Sam', ?, ?, ?, ?)`
			)
			.bind(
				id,
				row,
				slot,
				new Date(Date.now() - 3 * 86_400_000).toISOString(),
				new Date(Date.now() - 86_400_000).toISOString(),
				status,
				status === 'taken' ? new Date(Date.now() - 2 * 86_400_000).toISOString() : null
			)
			.run();

	it('tells a person their job is covered once somebody else holds it, without naming who', async () => {
		// The fixture: Dec 6 Camera is Riley's, Nov 29 Camera is still open.
		await decline('d1', 'Pat', '2026-12-06', 'tradCamera');
		await decline('d2', 'Pat', '2026-11-29', 'tradCamera');
		const { items, badge } = await forYou(db, pat());
		const mine = items.filter((i) => i.kind === 'covered');
		expect(mine).toHaveLength(1);
		expect(mine[0].key).toBe('covered:d1');
		expect(mine[0].title).toMatch(/^Camera.* on .*Dec.* is covered\.$/);
		expect(mine[0].detail).toBe('Thank you for telling us.');
		expect(mine[0].priority).toBe('fyi');
		expect(JSON.stringify(mine)).not.toContain('Riley');
		// FYI: never in the badge.
		expect(badge).toBe(badgeFor(items.filter((i) => i.kind !== 'covered')));
	});

	it('keeps it to the person who said they could not', async () => {
		await decline('d1', 'Pat', '2026-12-06', 'tradCamera');
		expect(await kindsOf(viewer('Jordan', ['volunteer']))).not.toContain('covered');
		expect(await kindsOf(viewer('Sam', ['coordinator']))).not.toContain('covered');
	});

	it('shows nothing when the person holds the job again', async () => {
		await decline('d1', 'Riley', '2026-12-06', 'tradCamera');
		expect(await kindsOf(viewer('Riley', ['volunteer']))).not.toContain('covered');
	});

	it('tells the person asked when the ask was covered another way, only once it is filled', async () => {
		await closedAsk('q1', '2026-12-06', 'tradCamera', 'taken');
		await closedAsk('q2', '2026-11-29', 'tradCamera', 'expired');
		const { items } = await forYou(db, pat());
		const mine = items.filter((i) => i.kind === 'ask-closed');
		expect(mine).toHaveLength(1);
		expect(mine[0].key).toBe('ask-closed:q1');
		expect(mine[0].title).toBe("Sam's ask was covered another way");
		expect(mine[0].priority).toBe('fyi');
		expect(mine[0].action).toBeUndefined();
		expect(JSON.stringify(mine)).not.toContain('Riley');
		expect(await kindsOf(viewer('Jordan', ['volunteer']))).not.toContain('ask-closed');
	});

	it('is never pushed', () => {
		expect(KIND_META.covered.push).toBe(false);
		expect(KIND_META['ask-closed'].push).toBe(false);
	});
});

describe('meetings in the centre', () => {
	it('asks for an answer, then keeps it quietly with the answer', async () => {
		const slug = await meeting('Camera practice');
		let item = (await forYou(db, pat())).items.find((i) => i.kind === 'meeting')!;
		expect(item.priority).toBe('answer');
		expect(item.detail).toContain('6:30 pm to 8:00 pm, Room 1');
		const who = { key: 'Pat', rota: 'Pat', roles: ['volunteer'] as AnyRole[] };
		expect((await answerMeeting(db, who, slug, 'maybe', TODAY)).ok).toBe(false);
		expect((await answerMeeting(db, who, 'nothing', 'yes', TODAY)).ok).toBe(false);
		expect((await answerMeeting(db, who, slug, 'yes', TODAY)).ok).toBe(true);
		item = (await forYou(db, pat())).items.find((i) => i.kind === 'meeting')!;
		expect(item.priority).toBe('fyi');
		expect(item.action).toEqual({ type: 'rsvp', meeting: slug, answer: 'yes' });
		await answerMeeting(db, who, slug, 'no', TODAY);
		item = (await forYou(db, pat())).items.find((i) => i.kind === 'meeting')!;
		expect(item.lines?.[0]).toBe("You can't make it");
		expect(item.lines?.[1]).toBe('Bring headphones.');
	});

	it('leaves out past meetings and ones for another team', async () => {
		await meeting('Old one', 'all', '2026-11-01');
		const band = await meeting('Band only', 'worship');
		expect(await kindsOf(pat())).not.toContain('meeting');
		const who = { key: 'Pat', rota: 'Pat', roles: ['volunteer'] as AnyRole[] };
		expect((await answerMeeting(db, who, band, 'yes', TODAY)).ok).toBe(false);
	});
});

describe('read state', () => {
	it('marks one item, then all, and the cursor only moves forward', async () => {
		await ask('r1', 'Pat', '2026-11-20T12:00:00.000Z');
		await offer('o1', 'accepted', '2026-11-20T11:00:00.000Z');
		const first = await forYou(db, pat('2026-11-21T10:00:00.000Z'));
		expect(first.items.find((i) => i.kind === 'offer')!.unread).toBe(true);
		await markRead(db, 'Pat', ['offer:o1']);
		const second = await forYou(db, pat('2026-11-21T10:00:00.000Z'));
		expect(second.items.find((i) => i.kind === 'offer')!.unread).toBe(false);
		expect(second.badge).toBe(first.badge - 1);

		await markAllRead(db, pat('2026-11-21T10:00:00.000Z'));
		const after = await forYou(db, pat('2026-11-21T10:00:00.000Z'));
		expect(after.unread).toBe(0);
		// What needs an answer still counts once read.
		expect(after.badge).toBe(after.items.filter((i) => i.priority === 'answer').length);
		expect(after.badge).toBeGreaterThan(0);
		await markAllRead(db, pat('2026-11-01T00:00:00.000Z'));
		expect((await readSeen(db, 'Pat'))?.seenAt).toBe('2026-11-21T10:00:00.000Z');
	});

	it("never marks another person's item", async () => {
		await offer('o1', 'accepted', new Date().toISOString());
		await markRead(db, 'Jordan', ['offer:o1']);
		expect((await forYou(db, pat())).items.find((i) => i.kind === 'offer')!.unread).toBe(true);
	});
});

describe('settings', () => {
	it('hides a muted group, but never what needs an answer', async () => {
		await ask('r1', 'Pat', '2026-11-20T12:00:00.000Z');
		await offer('o1', 'accepted', new Date().toISOString());
		const prefs = defaultPrefs();
		prefs.requests = { hub: false, email: true, push: true };
		await saveNoticePrefs(db, 'Pat', prefs);
		const kinds = await kindsOf(pat());
		expect(kinds).toContain('ask');
		expect(kinds).not.toContain('offer');
		expect((await noticePrefs(db, 'Pat')).requests).toEqual({
			hub: false,
			email: true,
			push: true
		});
		expect((await noticePrefs(db, 'Jordan')).requests).toEqual({
			hub: true,
			email: false,
			push: true
		});
	});
});

describe('new shoots', () => {
	// shoots.read is the Creative team's (step 7): a volunteer with only AV jobs gets no shoot item.
	const member = (now?: string) => viewer('Pat', ['volunteer', 'creative:member'], now);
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
		const list = await forYou(db, member());
		const item = list.items.find((i) => i.kind === 'shoot')!;
		expect(item.title).toBe('New shoot: Advent concert');
		expect(item.detail).toContain('2 spots left');
		expect(item.href).toBe('/my/shoots');
		expect(list.items.filter((i) => i.kind === 'shoot')).toHaveLength(1);
		await claimShoot(db, s.id, 'Pat', null, TODAY);
		expect(await kindsOf(member())).not.toContain('shoot');
	});

	it('tells an AV-only volunteer nothing about shoots', async () => {
		await shoot('Advent concert', '2026-12-06');
		expect(await kindsOf(pat())).not.toContain('shoot');
	});

	it('stops listing a full shoot, and never to someone without the capability', async () => {
		const s = await shoot('Choir day', '2026-12-13', 1);
		await claimShoot(db, s.id, 'Sam', null, TODAY);
		expect(await kindsOf(member())).not.toContain('shoot');
		await shoot('Another', '2026-12-20');
		expect(await kindsOf(viewer('Pat', ['viewer']))).not.toContain('shoot');
		expect(FOR_YOU_SOURCES.find((x) => x.kind === 'shoot')?.cap).toBe('shoots.read');
	});
});

// The game layer's own items (a level or badge not yet shown) are tested here; other tests that
// count items start with them already seen.
async function seeGame(rota: string) {
	const p = await loadXp({}, db, { person: rota, rota, roles: ['volunteer'], today: TODAY });
	await markXpSeen(db, rota, p.level.def.level, p.earned);
}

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

describe('events', () => {
	async function event(team: 'av' | 'creative' | 'worship', title: string, by = 'Jordan') {
		const r = await saveEvent(
			db,
			null,
			{
				team,
				title,
				date: '2026-12-05',
				start: '18:00',
				endTime: null,
				place: 'Hall',
				notes: '',
				roles: [{ id: '', name: 'Keys', needs: 2, jobKey: null }]
			},
			by
		);
		if (!r.ok) throw new Error(r.problem);
		return r.event;
	}
	const creative = () => viewer('Pat', ['volunteer', 'creative:member']);

	it('tells a team member about a new event of their team with a place open', async () => {
		await event('creative', 'Craft fair');
		await event('worship', 'Band night');
		const items = (await forYou(db, creative())).items.filter((i) => i.kind === 'event');
		expect(items.map((i) => i.title)).toEqual(['New event: Craft fair']);
		expect(items[0].detail).toContain('2 places open');
		expect(items[0].href).toMatch(/^\/my\/events\?open=/);
		expect(items[0].detail).not.toContain('Jordan');
	});

	it('says nothing about an event they made or already hold a place on', async () => {
		const ev = await event('creative', 'Craft fair', 'Pat');
		expect(await kindsOf(creative())).not.toContain('event');
		await event('creative', 'Second fair');
		const other = await event('creative', 'Third fair');
		await assignPlace(db, other.id, other.roles[0].id, 'Pat', 'Pat', TODAY);
		const titles = (await forYou(db, creative())).items
			.filter((i) => i.kind === 'event')
			.map((i) => i.title);
		expect(titles).toEqual(['New event: Second fair']);
		expect(ev.id).toBeTruthy();
	});

	it('tells a worship band member off the rota they were put on, by their key', async () => {
		const ev = await event('worship', 'Band night');
		await assignPlace(db, ev.id, ev.roles[0].id, 'guest:u1', 'Jordan', TODAY);
		const guest = viewer('Pat Typed', ['guest', 'worship:member'], undefined, { key: 'guest:u1' });
		const items = (await forYou(db, guest)).items.filter((i) => i.kind === 'event');
		expect(items.map((i) => [i.title, i.href])).toEqual([
			["You're on: Band night", '/worship-team']
		]);
		// The typed name never matches the place.
		expect(await placesGivenTo(db, 'Pat Typed', TODAY)).toEqual([]);
	});

	it('tells a lead about their own events short of crew, never another team', async () => {
		await event('creative', 'Craft fair');
		await event('worship', 'Band night');
		const lead = viewer('Pat', ['volunteer', 'creative:lead', 'creative:member']);
		const crew = (await forYou(db, lead)).items.filter((i) => i.kind === 'event-crew');
		expect(crew.map((i) => i.title)).toEqual(['Craft fair needs 2 more']);
		expect(crew[0].href).toMatch(/^\/my\/events\?tab=manage&crew=/);
		expect(await kindsOf(pat())).not.toContain('event-crew');
		expect(FOR_YOU_SOURCES.find((x) => x.kind === 'event-crew')?.cap).toBe('events.manage');
	});
});

describe('a special service in the bell', () => {
	const NOTE = 'Christmas Eve, one service at 5:00 pm';
	const special = () =>
		db
			.prepare(`UPDATE services SET special = 1, note = ? WHERE id = '2026-11-29'`)
			.bind(NOTE)
			.run();
	const texts = async (v: ForYouViewer, kind: string) =>
		(await forYou(db, v)).items
			.filter((i) => i.kind === kind)
			.map((i) => `${i.title} ${i.detail ?? ''}`)
			.join(' | ');

	it('names an accepted offer by the special, not the seat', async () => {
		await offer('o1', 'accepted', '2026-11-20T12:00:00.000Z');
		expect(await texts(pat('2026-11-21T08:00:00.000Z'), 'offer')).toContain('Traditional');
		await special();
		const said = await texts(pat('2026-11-21T08:00:00.000Z'), 'offer');
		expect(said).toContain('Christmas Eve');
		expect(said).not.toContain('Traditional');
	});

	it('names an open offer and an open ask for a leader by the special', async () => {
		await db
			.prepare(
				`INSERT INTO slot_offers (id, service_id, slot, person, created_at, status)
				 VALUES ('o2', '2026-11-29', 'tradCamera', 'Pat', '2026-11-20T10:00:00.000Z', 'open')`
			)
			.run();
		await ask('a1', 'Jordan', '2026-11-20T11:00:00.000Z');
		await special();
		const lead = viewer('Sam', ['coordinator'], '2026-11-21T08:00:00.000Z');
		const said = `${await texts(lead, 'open-offer')} ${await texts(lead, 'open-ask')}`;
		expect(said).toContain('Camera, Christmas Eve');
		expect(said).not.toContain('Traditional');
	});

	it('names a swap by the special on both sides', async () => {
		await db
			.prepare(
				`INSERT INTO swaps (id, person, service_id, slot, taker, status, created_at, expires_at, want_service_id, want_slot, agreed_at)
				 VALUES ('w1', 'Pat', '2026-11-29', 'tradCamera', 'Sam', 'agreed', '2026-11-20T10:00:00.000Z', '2099-01-01T00:00:00.000Z', '2026-12-06', 'tradCamera', '2026-11-20T11:00:00.000Z')`
			)
			.run();
		expect(
			await texts(
				viewer('Pat', ['volunteer', 'av:member'], '2026-11-21T08:00:00.000Z'),
				'swap-news'
			)
		).toContain('Traditional');
		await special();
		const said = await texts(
			viewer('Pat', ['volunteer', 'av:member'], '2026-11-21T08:00:00.000Z'),
			'swap-news'
		);
		expect(said).toContain('Christmas Eve 5:00 pm Camera');
		expect(said).toContain('Traditional Camera');
	});
});
