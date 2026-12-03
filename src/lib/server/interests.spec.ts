// "I'm interested", the invitation facts and the coordinators note over the real migrations
// (node:sqlite) and the fixture rota (placeholder names): one live row per person and key,
// take-back keeps the row, the "Needs you" row, the facts home decides from, and that the whole
// thing is only ever added to.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { adminQueue } from '#lib/admin-queue.js';
import { can } from '#lib/capabilities.js';
import { CONTENT_REGISTRY, editLinkFor } from '#lib/content-registry.js';
import { modulesFor } from '#lib/home/index.js';
import { isHomeMarkKey } from './home-marks';
import { getMark, moveMarkForward } from './home-marks';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { loadHomeData, type HomeCtx } from './home-data';
import { liveNote, saveNote, takeNoteDown } from './coordinator-note';
import { loadInviteFacts, saveInvite } from './invites';
import {
	expressInterest,
	interestedJobs,
	interestsForQueue,
	interestsOf,
	interestsWaiting,
	markInterestHandled,
	myInterests,
	withdrawInterest
} from './interests';
import { saveJobWording } from './job-wording';
import { homeTeams } from './home-data';

const NOW = new Date('2026-12-02T15:00:00Z');
const TODAY = '2026-12-02';
// Training row "Sam Example": Trained in sound and stream, Training in pro; not camera.
const SAM = 'Sam Example';

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});

describe('interests', () => {
	it('keeps one live row per person and key, and takes it back without deleting', async () => {
		expect(await expressInterest(db, SAM, 'photo', NOW)).toEqual({ ok: true, already: false });
		expect(await expressInterest(db, SAM, 'photo', NOW)).toEqual({ ok: true, already: true });
		expect(await myInterests(db, SAM)).toHaveLength(1);
		expect(await withdrawInterest(db, SAM, 'photo')).toBe(true);
		expect(await withdrawInterest(db, SAM, 'photo')).toBe(false);
		expect(await myInterests(db, SAM)).toHaveLength(0);
		// A new press after taking it back is a new live row; the old one is still there.
		await expressInterest(db, SAM, 'photo', NOW);
		const all = await db
			.prepare(`SELECT withdrawn_at FROM interests WHERE person = ?`)
			.bind(SAM)
			.all();
		expect(all.results).toHaveLength(2);
		expect(await myInterests(db, SAM)).toHaveLength(1);
	});

	it('refuses anything that is not an invitation (worship and youth never are)', async () => {
		for (const key of ['worship', 'youth', 'band', '']) {
			expect((await expressInterest(db, SAM, key)).ok).toBe(false);
		}
		expect((await expressInterest(db, '', 'photo')).ok).toBe(false);
		expect(
			(await db.prepare(`SELECT COUNT(*) AS n FROM interests`).first<{ n: number }>())!.n
		).toBe(0);
	});

	it("is scoped to the person: one person cannot withdraw another's", async () => {
		await expressInterest(db, SAM, 'photo');
		expect(await withdrawInterest(db, 'Pat Example', 'photo')).toBe(false);
		expect(await myInterests(db, SAM)).toHaveLength(1);
	});

	it('gives the Needs you row, by first name, until a coordinator is in touch', async () => {
		await expressInterest(db, SAM, 'photo', NOW);
		await expressInterest(db, 'guest:abc', 'social', NOW);
		const rows = await interestsForQueue(db);
		expect(rows).toEqual([
			{ person: 'Sam', rota: SAM, job: 'Photo' },
			{ person: 'Someone', rota: null, job: 'Social' }
		]);
		const [one] = adminQueue({
			cant: [],
			asked: 0,
			offers: 0,
			weeks: [],
			enquiries: 0,
			signOffs: [],
			sync: 'ok',
			interests: [rows[0]]
		});
		expect(one).toMatchObject({
			key: 'interests',
			kind: 'Interest',
			title: 'Sam would like to try Photo',
			href: `/admin/people/${encodeURIComponent(SAM)}#interests`
		});
		const [many] = adminQueue({
			cant: [],
			asked: 0,
			offers: 0,
			weeks: [],
			enquiries: 0,
			signOffs: [],
			sync: 'ok',
			interests: rows
		});
		expect(many.title).toBe('2 people would like to try something new');
		// In touch: gone from the queue, still on the person's page, still withdrawable.
		const [first] = await interestsWaiting(db);
		expect(await markInterestHandled(db, first.id, 'Lee')).toBe(true);
		expect(await markInterestHandled(db, first.id, 'Lee')).toBe(false);
		expect(await interestsWaiting(db)).toHaveLength(1);
		expect((await interestsOf(db, SAM))[0].handledAt).not.toBeNull();
		expect(await withdrawInterest(db, SAM, 'photo')).toBe(true);
	});

	it('a withdrawn interest leaves the queue, and 4b can read the jobs someone is interested in', async () => {
		await expressInterest(db, SAM, 'video');
		await expressInterest(db, SAM, 'social');
		expect(await interestedJobs(db, SAM)).toEqual(['video']);
		await withdrawInterest(db, SAM, 'video');
		expect(await interestedJobs(db, SAM)).toEqual([]);
		expect(await interestsWaiting(db)).toHaveLength(1);
	});

	it('the actions need a team member: the capability the endpoint asks for', () => {
		expect(can(['volunteer'], 'team.enter')).toBe(true);
		expect(can(['guest'], 'team.enter')).toBe(false);
		expect(can(['volunteer'], 'rota.read')).toBe(false);
		expect(can(['volunteer', 'coordinator'], 'rota.read')).toBe(true);
	});
});

describe('home marks for the note and invitations', () => {
	it('accepts only the note and invite:<key> beside visit', () => {
		expect(isHomeMarkKey('note')).toBe(true);
		expect(isHomeMarkKey('invite:photo')).toBe(true);
		expect(isHomeMarkKey('invite:worship')).toBe(false);
		expect(isHomeMarkKey('invite:')).toBe(false);
		expect(isHomeMarkKey('anything')).toBe(false);
	});

	it('moves forward only', async () => {
		await moveMarkForward(db, SAM, 'invite:photo', 'not-now', new Date('2026-12-02T10:00:00Z'));
		expect(
			await moveMarkForward(db, SAM, 'invite:photo', 'not-now', new Date('2026-12-01T10:00:00Z'))
		).toBe(false);
		expect((await getMark(db, SAM, 'invite:photo'))?.at).toBe('2026-12-02T10:00:00.000Z');
	});
});

describe('the invitation facts', () => {
	const ctx = (rota: string, key = rota) => ({ rota, key, teams: [], today: TODAY });

	it('count open Sundays for the six jobs only, distinct days, next eight weeks', async () => {
		const f = (await loadInviteFacts(db, ctx('Nobody Here')))!;
		expect(f.open).toEqual({ pp: 4, sound: 1 });
		// Photo and Video are whole-Sunday slots: empty means nobody, never "open".
		expect(f.open.photo).toBeUndefined();
		expect(f.open.video).toBeUndefined();
		expect(f.mine).toEqual([]);
	});

	it('know the jobs the person already does, from the Training tab', async () => {
		const f = (await loadInviteFacts(db, ctx(SAM)))!;
		expect([...f.mine].sort()).toEqual(['pp', 'sound', 'stream']);
	});

	it('read "Looking for people" and the words from published invite rows and job wording', async () => {
		await saveInvite(
			db,
			'photo',
			{ looking: true, open: 'We need you on {openSundays} Sundays.' },
			'Looking',
			'Lee',
			undefined,
			NOW
		);
		await saveInvite(
			db,
			'social',
			{ looking: false, text: 'Make posts with us.' },
			'Social words',
			'Lee',
			undefined,
			NOW
		);
		await saveJobWording(
			db,
			'photo',
			{ ...(await wording('photo')), need: 'Bring a phone.' },
			'x',
			'Lee',
			undefined,
			NOW
		);
		const f = (await loadInviteFacts(db, ctx('Nobody Here')))!;
		expect(f.looking).toEqual(['photo']);
		expect(f.words.photo.open).toBe('We need you on {openSundays} Sundays.');
		expect(f.words.social.text).toBe('Make posts with us.');
	});

	it('hold a newcomer back for two weeks after their first Sunday, and carry "Not now" and interest', async () => {
		await db
			.prepare(`INSERT INTO newcomer_welcome (person, first_seen) VALUES (?, ?)`)
			.bind('Nobody Here', '2026-11-25T10:00:00.000Z')
			.run();
		expect((await loadInviteFacts(db, ctx('Nobody Here')))!.quietUntil).toBe('2026-12-09');
		await db
			.prepare(`UPDATE newcomer_welcome SET first_seen = ? WHERE person = ?`)
			.bind('2026-10-01T10:00:00.000Z', 'Nobody Here')
			.run();
		expect((await loadInviteFacts(db, ctx('Nobody Here')))!.quietUntil).toBeNull();
		await moveMarkForward(db, 'Nobody Here', 'invite:pp', 'not-now', NOW);
		await expressInterest(db, 'Nobody Here', 'sound', NOW);
		const f = (await loadInviteFacts(db, ctx('Nobody Here')))!;
		expect(f.notNow.pp).toBe(NOW.toISOString());
		expect(f.interested).toEqual([{ key: 'sound', at: NOW.toISOString() }]);
	});

	it('never leak a name: the facts are counts, keys and words', async () => {
		await expressInterest(db, 'Pat Example', 'photo', NOW);
		const f = await loadInviteFacts(db, ctx('Nobody Here'));
		expect(JSON.stringify(f)).not.toContain('Pat');
	});
});

async function wording(key: Parameters<typeof saveJobWording>[1]) {
	const { defaultJobWording } = await import('#lib/job-wording.js');
	return defaultJobWording(key);
}

describe('the coordinators note, stored', () => {
	it('is live at once on save, a new version each time, and archived when taken down', async () => {
		expect(await liveNote(db)).toBeNull();
		const a = await saveNote(
			db,
			{ title: 'Advent', body: 'Rehearsal is Thursday.' },
			'First',
			'Lee',
			undefined,
			new Date('2026-12-01T10:00:00Z')
		);
		expect(a.ok).toBe(true);
		const v1 = (await liveNote(db))!;
		expect(v1).toMatchObject({ title: 'Advent', body: 'Rehearsal is Thursday.' });
		await saveNote(
			db,
			{ title: 'Advent', body: 'Rehearsal is Friday.' },
			'Moved',
			'Lee',
			undefined,
			new Date('2026-12-02T10:00:00Z')
		);
		const v2 = (await liveNote(db))!;
		expect(v2.version).not.toBe(v1.version);
		expect(v2.body).toBe('Rehearsal is Friday.');
		await takeNoteDown(db, 'Lee');
		expect(await liveNote(db)).toBeNull();
		// A later save brings a note back (nothing was deleted).
		await saveNote(db, { title: 'Back', body: 'Hello again.' }, 'Again', 'Lee');
		expect((await liveNote(db))?.title).toBe('Back');
		const revs = await db
			.prepare(`SELECT COUNT(*) AS n FROM document_revisions`)
			.first<{ n: number }>();
		expect(revs!.n).toBeGreaterThan(4);
	});

	it('is read once per version: the mark holds the version, a new publish opens it again', async () => {
		await saveNote(
			db,
			{ title: 'Advent', body: 'Hello.' },
			'First',
			'Lee',
			undefined,
			new Date('2026-12-01T10:00:00Z')
		);
		const v1 = (await liveNote(db))!;
		const ctx = async (): Promise<HomeCtx> => ({
			rota: SAM,
			key: SAM,
			roles: ['volunteer'],
			teams: await homeTeams(db, { rota: SAM, email: '', roles: ['volunteer'] }, TODAY),
			today: TODAY,
			now: NOW,
			live: false,
			next: null,
			welcome: false,
			setUp: null
		});
		const noteView = async () => {
			const c = await ctx();
			const data = await loadHomeData(db, c);
			const m = modulesFor({
				person: { rota: SAM, roles: ['volunteer'], teams: c.teams },
				now: NOW,
				data
			});
			return m.find((x) => x.id === 'note')?.view;
		};
		expect(await noteView()).toMatchObject({ open: true });
		await moveMarkForward(db, SAM, 'note', v1.version, NOW);
		expect(await noteView()).toMatchObject({ open: false });
		await saveNote(
			db,
			{ title: 'Advent', body: 'Changed.' },
			'Edit',
			'Lee',
			undefined,
			new Date('2026-12-02T11:00:00Z')
		);
		expect(await noteView()).toMatchObject({ open: true });
	});
});

describe('the content registry', () => {
	it('lists the note under news.edit and the invitations under pages.edit', () => {
		const note = CONTENT_REGISTRY.find((c) => c.id === 'note')!;
		const invites = CONTENT_REGISTRY.find((c) => c.id === 'invites')!;
		expect(note).toMatchObject({ cap: 'news.edit', status: { from: 'documents', kind: 'note' } });
		expect(invites).toMatchObject({
			cap: 'pages.edit',
			status: { from: 'documents', kind: 'invite' }
		});
		expect(editLinkFor('note', ['volunteer', 'editor'])).toBe('/admin/content/note');
		expect(editLinkFor('note', ['volunteer'])).toBeNull();
		expect(editLinkFor('invites', ['volunteer', 'coordinator'])).toBe('/admin/content/invites');
		expect(editLinkFor('invites', ['guest', 'worshipLead'])).toBeNull();
	});
});

void readFileSync;
