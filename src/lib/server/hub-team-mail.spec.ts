// News, email and push for a team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md slice 7, the mail
// part). Made-up team `xyz`, placeholder people, a fake sender: nothing leaves this file. Its
// leader's post reaches its own people and nobody else, by email, on the phone and in the hub; the
// first four teams' posts reach exactly who they did.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Snapshot } from '../rota-types';
import {
	fixedAudiences,
	audienceChoices,
	audienceWords,
	fitsReader,
	hubTeamOf,
	isAudience,
	readAnnouncementMeta,
	type Audience
} from '#lib/announcements.js';
import type { AnyRole } from '#lib/capabilities.js';
import { holdKindsFor, TEAM_EMAILS, teamEmailsOf } from '#lib/email-holds.js';
import { newsTeamOf, teamsWithPosts } from '#lib/news-view.js';
import { setTeamFeatures } from '#lib/team-features.js';
import { setTeamNames } from '#lib/team-names.js';
import { TEAM_IDS } from '#lib/teams.js';
import { canEditNewsFor, newsAudiencesFor, startAudienceFor } from '#lib/worship-access.js';
import { audienceSizes, createAnnouncement, newsFor, readerFor } from './announcements';
import { memoryD1 } from './d1-sqlite.testutil';
import { publish, saveDraft } from './documents';
import { forYou } from './for-you';
import { markNewsSent } from './news-send';
import { readerTeam, replyTeamOf, teamLeadAddresses } from './reply-to';
import { seedRota } from './rota-seed.testutil';
import { runRoundupMail, type RoundupEnv } from './roundup-mail';
import { scopeFor } from './search/viewer';
import { addTeamMember } from './team-members';
import { createTeam } from './teams-manage';
import { loadTeamFeatures, loadTeamNames } from './teams-db';

const ENV = {
	MAIL_API_KEY: 'test-key-not-real',
	MAIL_FROM: 'Crestview Media <media@example.org>',
	LINK_SECRET: 'test-link-secret-not-real',
	PUBLIC_ORIGIN: 'https://hub.example.org',
	MAIL_REPLY_TO: 'office@example.org'
} as RoundupEnv;
const NOW = new Date('2027-03-04T15:00:00Z');
const TODAY = '2027-03-04';
const LEAD = ['guest', 'xyz:lead'] as AnyRole[];
const MEMBER = ['guest', 'xyz:member'] as AnyRole[];

let db: ReturnType<typeof memoryD1>;
let fetcher: ReturnType<typeof vi.fn>;
const sent = () =>
	fetcher.mock.calls.map((c) => JSON.parse((c[1] as RequestInit).body as string)) as {
		to: string[];
		subject: string;
		reply_to?: string[];
	}[];
const person = (rota: string): Person => ({
	...(structuredClone((fixture as unknown as Snapshot).people[0]) as Person),
	rota,
	full: `${rota} Example`,
	email: `${rota.toLowerCase()}@example.org`,
	status: 'On rota',
	guardian: ''
});
async function post(title: string, audience: Audience) {
	const made = await createAnnouncement(db, title, 'Pat', NOW, audience);
	if (!made.ok) throw new Error(made.problem);
	await saveDraft(
		db,
		made.doc.id,
		{ title, body: 'Placeholder words.', meta: { audience, pinUntil: null }, note: 'new' },
		'Pat',
		NOW
	);
	await publish(db, made.doc.id, 'Pat', 'new', NOW);
	return made.doc.slug;
}
const retire = async () => {
	await db.prepare(`UPDATE teams SET retired_at = '2027-01-01' WHERE key = 'xyz'`).run();
	await loadTeamNames(db);
};

beforeEach(async () => {
	db = memoryD1();
	fetcher = vi.fn(async () => new Response('{"id":"x"}'));
	const snap = structuredClone(fixture) as unknown as Snapshot;
	snap.people = [person('Sam'), person('Pat'), person('Jordan')];
	await seedRota(db, snap);
	await createTeam(db, 'Pat', ['admin'], { key: 'xyz', name: 'Welcome' });
	await loadTeamNames(db);
	await loadTeamFeatures(db);
	await addTeamMember(db, { subject: 'Jordan', kind: 'rota', team: 'xyz', level: 'lead' }, 'Pat');
	await addTeamMember(db, { subject: 'Sam', kind: 'rota', team: 'xyz', level: 'member' }, 'Pat');
});
afterEach(() => {
	setTeamNames(null);
	setTeamFeatures(null);
});

describe('a hub-added team as an audience', () => {
	it('is offered by name while in use; without one the list is the fixed one', async () => {
		expect(audienceChoices()).toContainEqual({ value: 'team:xyz', label: 'The Welcome team' });
		expect(audienceWords('team:xyz')).toBe('For the Welcome team');
		await retire();
		expect(audienceChoices()).toEqual(fixedAudiences());
		expect(isAudience('team:xyz')).toBe(false);
		setTeamNames(null);
		expect(audienceChoices()).toEqual(fixedAudiences());
	});

	it('is never a built-in team, a job or a made-up key', () => {
		for (const v of ['xyz', 'team:av', 'team:nope', 'team:', 'TEAM:xyz', 'team:xyz '])
			expect(isAudience(v), v).toBe(false);
		expect(hubTeamOf('worship')).toBeNull();
	});

	it('a post whose team is retired or unread stays that team’s, never everyone’s', async () => {
		const nobody = {
			seesAll: false,
			jobs: new Set<string>(),
			services: new Set<string>(),
			worship: true,
			creative: true
		};
		for (const go of [async () => {}, retire, async () => setTeamNames(null)]) {
			await go();
			const m = readAnnouncementMeta({ audience: 'team:xyz' });
			expect(m.audience).toBe('team:xyz');
			expect(fitsReader(m.audience, nobody)).toBe(false);
		}
		expect(readAnnouncementMeta({ audience: 'nonsense' }).audience).toBe('all');
	});
});

describe('who writes it', () => {
	it('its leader writes for their team only, as the Creative leader does for Creative', () => {
		expect(newsAudiencesFor(LEAD)).toEqual(['team:xyz']);
		expect(startAudienceFor(LEAD)).toBe('team:xyz');
		for (const a of audienceChoices().map((c) => c.value))
			expect(canEditNewsFor(LEAD, a), a).toBe(a === 'team:xyz');
		expect(newsAudiencesFor(MEMBER)).toEqual([]);
		expect(newsAudiencesFor(['guest', 'creative:lead'])).toEqual(['creative']);
		expect(canEditNewsFor(['guest', 'creative:lead'], 'team:xyz')).toBe(false);
		expect(newsAudiencesFor(['coordinator'])).toBeNull();
	});

	it('stops when the team is retired', async () => {
		await retire();
		expect(newsAudiencesFor(LEAD)).toEqual([]);
	});
});

describe('who it reaches', () => {
	it('in the hub: its people and those who see everything', async () => {
		await post('Welcome news', 'team:xyz');
		await post('Creative news', 'creative');
		const titles = async (rota: string | null, roles: AnyRole[]) =>
			(await newsFor(db, await readerFor(db, rota, roles, TODAY), rota, TODAY)).map((n) => n.title);
		expect(await titles(null, MEMBER)).toEqual(['Welcome news']);
		expect(await titles('Sam', ['volunteer', 'av:member', 'xyz:member'] as AnyRole[])).toEqual([
			'Welcome news'
		]);
		expect(await titles('Pat', ['volunteer', 'av:member'])).toEqual([]);
		expect(await titles(null, ['guest', 'creative:lead'])).toEqual(['Creative news']);
		expect((await titles('Pat', ['volunteer', 'coordinator'])).sort()).toEqual([
			'Creative news',
			'Welcome news'
		]);
	});

	it('in search: the token goes to its people only', async () => {
		const auds = async (roles: AnyRole[]) =>
			(await scopeFor(db, { rota: 'Sam', roles, today: TODAY } as never)).auds;
		expect(await auds(['volunteer', 'av:member', 'xyz:member'] as AnyRole[])).toContain(
			'news:team:xyz'
		);
		expect(await auds(['volunteer', 'av:member'])).not.toContain('news:team:xyz');
	});

	it('by email: its two people, once, with replies to its leader', async () => {
		const slug = await post('Welcome news', 'team:xyz');
		await markNewsSent(db, { slug, by: 'Jordan', recipients: 2 }, NOW);
		const run = () =>
			runRoundupMail(db, { ...ENV, DB: db } as RoundupEnv, NOW, {
				fetch: fetcher as unknown as typeof fetch
			});
		expect(await run()).toBe(2);
		expect(
			sent()
				.map((m) => m.to[0])
				.sort()
		).toEqual(['jordan@example.org', 'sam@example.org']);
		for (const m of sent()) expect(m.reply_to).toEqual(['jordan@example.org']);
		expect(await run()).toBe(0);
	});

	it('on the phone: the push item is its people’s only', async () => {
		const slug = await post('Welcome news', 'team:xyz');
		await markNewsSent(db, { slug, by: 'Jordan', recipients: 2 }, NOW);
		const pushed = async (rota: string, roles: AnyRole[]) =>
			(await forYou(db, { rota, roles, today: TODAY, now: NOW.toISOString() })).items
				.filter((i) => i.kind === 'news-push')
				.map((i) => i.title);
		expect(await pushed('Sam', ['volunteer', 'av:member', 'xyz:member'] as AnyRole[])).toEqual([
			'Welcome news'
		]);
		expect(await pushed('Pat', ['volunteer', 'av:member'])).toEqual([]);
		expect(await pushed('Pat', ['guest', 'creative:member'])).toEqual([]);
	});

	it('by email: nobody once the team is retired', async () => {
		const slug = await post('Welcome news', 'team:xyz');
		await markNewsSent(db, { slug, by: 'Jordan', recipients: 2 }, NOW);
		await retire();
		await runRoundupMail(db, ENV, NOW, { fetch: fetcher as unknown as typeof fetch });
		expect(sent()).toEqual([]);
	});

	it('the composer counts the same people the email reaches', async () => {
		const sizes = await audienceSizes(db, TODAY, '', '');
		expect(sizes['team:xyz']).toBe(2);
		await addTeamMember(
			db,
			{ subject: 'guest@example.com', kind: 'email', team: 'xyz', level: 'member', name: 'Guest' },
			'Pat'
		);
		const after = await audienceSizes(db, TODAY, '', '');
		expect(after['team:xyz']).toBe(3);
		expect(after.all).toBe(sizes.all + 1);
		for (const a of fixedAudiences())
			if (a.value !== 'all') expect(after[a.value]).toBe(sizes[a.value]);
	});
});

describe('replies, holds and the news filter', () => {
	it('replies go to the team’s own leaders; the four answer as before', async () => {
		expect(await teamLeadAddresses(db, 'xyz')).toEqual(['jordan@example.org']);
		expect(TEAM_IDS.map(replyTeamOf)).toEqual(['av', 'creative', 'av', 'worship']);
		expect(replyTeamOf('xyz')).toBe('xyz');
		const none = {
			seesAll: false,
			jobs: new Set<string>(),
			services: new Set<string>(),
			worship: false
		};
		expect(readerTeam(none)).toBe('av');
		expect(readerTeam({ ...none, teams: new Set(['xyz']) })).toBe('xyz');
		expect(readerTeam({ ...none, worship: true, teams: new Set(['xyz']) })).toBe('worship');
	});

	it('its leader may hold no email kind the Creative leader may not', async () => {
		for (const t of TEAM_IDS) expect(teamEmailsOf(t)).toEqual(TEAM_EMAILS[t]);
		expect([...teamEmailsOf('xyz')].sort()).toEqual(['academy', 'digest', 'events', 'news']);
		for (const k of holdKindsFor(['xyz'], false)) expect(TEAM_EMAILS.creative).toContain(k);
		expect(teamEmailsOf('nope')).toEqual([]);
	});

	it('has its own filter once it has a post', () => {
		expect(newsTeamOf('team:xyz')).toBe('xyz');
		expect(teamsWithPosts([{ audience: 'team:xyz' }, { audience: 'worship' }])).toEqual([
			'worship',
			'xyz'
		]);
	});
});
