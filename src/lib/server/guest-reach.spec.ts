// Teams plan step 5, "Guest reach": what people off the rota who hold only a Creative or Youth
// team role (or the old creativeLead / youth grants) can open in the team area, over the real
// migrations (node:sqlite). Placeholder names only. Permission, so nothing here is behind the
// teamFocus setting.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import type { CourseMeta } from '#lib/courses.js';
import {
	CAPABILITY_NAMES,
	can,
	rolesOf,
	type Capability,
	type GrantRole
} from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { TEAM_ROLES, type TeamRole } from '#lib/teams.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { landingFor } from './access';
import { saveHubSettings } from './hub-settings';
import { createDocument, publish } from './documents';
import { courseVisibleTo, liveCourse, liveCourseFor } from './courses';
import { createShoot } from './shoots';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const teamLayout = await import('../../routes/(team)/+layout.server.js');
const libraryPage = await import('../../routes/(team)/my/learn/library/+page.server.js');
const coursePage = await import('../../routes/(team)/my/learn/c/[course]/+page.server.js');
const shootsPage = await import('../../routes/(team)/my/shoots/+page.server.js');
const forYouPage = await import('../../routes/(team)/my/for-you/+page.server.js');

const guest = (grants: GrantRole[], team: TeamRole[], o: { id?: string } = {}): App.Locals => ({
	user: { id: o.id ?? 'u-guest', email: 'someone@example.org', name: 'Riley Guest' },
	rota: 'Riley Guest',
	role: 'guest',
	roles: rolesOf('guest', grants, team),
	shared: false,
	onRota: false
});
const creativeMember = () => guest([], ['creative:member']);
const creativeLead = () => guest([], ['creative:lead']);
const youthMember = () => guest([], ['youth:member']);
const youthLead = () => guest([], ['youth:lead']);
const volunteer = (): App.Locals => ({
	...guest([], []),
	rota: 'Pat',
	role: 'volunteer',
	roles: rolesOf('volunteer'),
	onRota: true
});
// A volunteer who is also a (derived) Creative member: the one kind of volunteer with shoots.read.
const creativeVolunteer = (): App.Locals => ({
	...volunteer(),
	roles: rolesOf('volunteer', [], ['creative:member'])
});

const url = (path: string) => new URL(`https://hub.example${path}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url: url('/my'), depends: () => {}, setHeaders: () => {}, ...ev });

async function status(p: Promise<unknown>): Promise<number | 'redirect' | 'ok'> {
	try {
		await p;
		return 'ok';
	} catch (e) {
		if (isRedirect(e)) return 'redirect';
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

const course = (slug: string, job: string | null, team?: 'worship') => ({
	kind: 'course',
	slug,
	title: slug,
	body: '',
	meta: {
		summary: 'A short course.',
		job,
		...(team ? { team } : {}),
		level: 'Beginner',
		order: 0,
		lessons: [{ id: 'one', guide: `learn/${slug}/one`, minutes: 5, links: [] }],
		quiz: {
			passMark: 50,
			questions: [{ id: 'q1', prompt: 'Which?', choices: ['This', 'That'], answer: 0, why: 'Yes.' }]
		}
	}
});
const COURSES = [
	course('booth-basics', null),
	course('band-and-booth', null, 'worship'),
	course('photo-basics', 'photo'),
	course('social-captions', null),
	course('youth-social-basics', null)
];

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(new Date('2026-11-23T15:00:00Z'));
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
	for (const c of COURSES) {
		const made = await createDocument(env.DB, c, 'Sam');
		if (!made.ok) throw new Error('course');
		await publish(env.DB, made.doc.id, 'Sam');
	}
});
afterEach(() => vi.useRealTimers());

const youthOn = () =>
	saveHubSettings(
		env.DB,
		{ ...HUB_SETTINGS_DEFAULTS, youthAccount: true },
		'On for the test',
		'Pat'
	);

/** Every capability a role string holds on its own, as a sorted list. */
const held = (r: TeamRole | GrantRole) =>
	CAPABILITY_NAMES.filter((c) => can([r], c)).sort() as Capability[];

describe('what each team role holds on its own (the whole list, written out)', () => {
	// Hand-written so any new power for a team role has to change this table, with Nathan's yes.
	const COMMON: Capability[] = ['notices.read', 'tours.use'];
	const TABLE: Record<TeamRole, Capability[]> = {
		// The booth's kit (slice 5 of docs/TEAM-AUDIENCES-PLAN.md): moved here from the base volunteer.
		'av:member': [
			'service.read',
			'booth.status',
			'checklists.use',
			'faults.report',
			'galleries.read',
			'gear.read',
			'live.follow',
			'swaps.use'
		],
		'creative:member': [
			'service.read',
			'todos.read',
			...COMMON,
			'academy.guest',
			'brand.read',
			'courses.creative',
			'galleries.read',
			'guides.read',
			// The Creative team makes the loop slides (flow audit package 7, 2026-12-11).
			'loop.view',
			'prep.read',
			'social.read',
			'shoots.read',
			'reviews.read',
			// Swaps between Creative rota holders (docs/CREATIVE-SPLIT-PLAN.md step 2).
			'swaps.use',
			// Flow audit package 1 (2026-12-11, Nathan's yes): the shared team pages that are not AV kit.
			'chat.ai',
			'chat.post',
			'chat.react',
			'chat.read',
			'chat.voice',
			'insights.read',
			'news.read',
			'requests.send',
			'shoots.claim',
			'team.directory'
		],
		'creative:lead': [
			'service.read',
			'jobs.creative',
			'services.edit',
			'services.read',
			'todos.read',
			...COMMON,
			'academy.guest',
			'admin.enter',
			'band.read',
			'brand.edit',
			'brand.read',
			'chat.moderate',
			'chat.oversee',
			'chat.rooms.manage',
			'clips.approve',
			'content.list',
			'courses.creative',
			'creative.news',
			'events.manage',
			'galleries.manage',
			'galleries.read',
			'fieldcards.edit',
			'guides.read',
			'loop.manage',
			'loop.view',
			'news.write',
			'prep.manage',
			'prep.read',
			'requests.manage',
			'requests.send',
			'shoots.manage',
			'shoots.read',
			'reviews.approve',
			'reviews.read',
			'social.manage',
			'social.read',
			'teams.lead',
			'swaps.use',
			// Flow audit package 1 (2026-12-11, Nathan's yes): the shared team pages that are not AV kit.
			'chat.ai',
			'chat.post',
			'chat.react',
			'chat.read',
			'chat.voice',
			'insights.read',
			'news.read',
			'shoots.claim',
			'team.directory',
			// The hub-wide pages every team lead keeps (docs/CREATIVE-SPLIT-PLAN.md answer 15, the
			// `leader` rows). Never an AV rota, roster, training or under-18 read.
			'feedback.triage',
			'glossary.edit',
			'guides.edit',
			'guides.publish',
			'media.upload',
			'pages.edit',
			'pages.publish',
			'tours.counts',
			'verses.edit'
		],
		'youth:member': [...COMMON, 'social.youth.make'],
		'youth:lead': [
			...COMMON,
			'admin.enter',
			'social.youth.approve',
			'social.youth.make',
			'social.youth.oversee',
			'teams.lead'
		],
		'worship:member': [
			'service.read',
			'todos.read',
			...COMMON,
			'academy.guest',
			'band.read',
			// Served like the other teams (2026-12-09): chat, the directory, feedback and the library.
			'chat.ai',
			'chat.post',
			'chat.react',
			'chat.read',
			'chat.voice',
			'feedback.send',
			'library.read',
			'team.directory',
			'galleries.read',
			'guides.read',
			'live.follow',
			'worship.enter',
			'worship.read',
			// Flow audit package 1 (2026-12-11): news, own numbers and media requests.
			'insights.read',
			'news.read',
			'requests.send'
		],
		'worship:lead': [
			'service.read',
			'jobs.worship',
			'services.edit',
			'services.read',
			'todos.read',
			...COMMON,
			'academy.guest',
			'admin.enter',
			'band.enquiries',
			'band.manage',
			'band.people',
			'band.read',
			'choir.manage',
			// A chat leader (2026-12-05): the same chat capabilities as a coordinator.
			'chat.ai',
			'chat.moderate',
			'chat.oversee',
			'chat.post',
			'chat.react',
			'chat.read',
			'chat.rooms.manage',
			'chat.voice',
			'content.list',
			'courses.review',
			'events.manage',
			'feedback.send',
			'insights.read',
			'library.read',
			'news.read',
			'requests.send',
			'team.directory',
			'galleries.read',
			'guides.read',
			'live.follow',
			'news.write',
			'order.edit',
			'worship.desk',
			'worship.enter',
			// Their own week's files (flow audit, Worship 7).
			'worship.manage',
			'worship.guides',
			'teams.lead',
			'worship.news',
			'worship.read'
		]
	};
	for (const role of TEAM_ROLES)
		it(`${role}`, () => {
			expect(held(role)).toEqual([...TABLE[role]].sort());
		});

	it('no team role reaches minors, the rota, the directory, contacts, enquiries or health', () => {
		const never: Capability[] = [
			'minors.read',
			'minors.manage',
			'rota.read',
			'rota.edit',
			'roster.edit',
			'setup.edit',
			'team.directory',
			'enquiries.read',
			'health.read',
			'profiles.moderate',
			'team.enter',
			'gear.read',
			'library.read',
			'practice.play',
			'thanks.receive',
			'swaps.use'
		];
		// av:member carries gear and swaps since slice 5 (docs/TEAM-AUDIENCES-PLAN.md), but accessFor
		// never hands it to a guest (teams.spec.ts "an old AV Training mark never hands AV
		// capabilities to someone off the rota"), so it still opens nothing to anyone off the rota.
		const avTeam: Capability[] = ['gear.read', 'swaps.use'];
		for (const role of TEAM_ROLES)
			for (const cap of never)
				if (
					!(role === 'av:member' && avTeam.includes(cap)) &&
					// Photo and Video swaps inside the Creative rota (step 2): swaps.ts keeps them in team.
					!(role.startsWith('creative:') && cap === 'swaps.use') &&
					// The worship team has the directory and the library (2026-12-09).
					!(role.startsWith('worship:') && (cap === 'team.directory' || cap === 'library.read')) &&
					// The Creative team has the directory too (flow audit 2026-12-11, package 1).
					!(role.startsWith('creative:') && cap === 'team.directory')
				)
					expect(can([role], cap), `${role} ${cap}`).toBe(false);
	});

	it('the old grants that the team roles replace hold the same new rows', () => {
		const pairs: [GrantRole, TeamRole][] = [['creativeLead', 'creative:lead']];
		for (const [grant, team] of pairs) expect(held(grant), grant).toEqual(held(team));
		// The raw youth grants hold nothing on their own (the Youth switch decides, through accessFor).
		expect(held('youthCreator')).toEqual([]);
		expect(held('youthApprover')).toEqual([]);
	});
});

describe('the team layout allow list for people off the rota', () => {
	const open = async (who: App.Locals, path: string) =>
		await status(call(teamLayout.load, { locals: who, url: url(path) }));
	const ACADEMY = [
		'/my/learn',
		'/my/learn/library',
		'/my/learn/progress',
		'/my/learn/xp',
		'/my/learn/c/photo-basics',
		'/my/for-you'
	];
	// The AV kit and the Roster's own pages stay shut off the rota.
	const CLOSED = [
		'/my',
		'/my/gear',
		'/my/help',
		'/my/learn/paths',
		'/my/learn/practice',
		'/my/swap',
		'/my/checklist',
		'/my/check-in',
		'/my/rota',
		'/my/availability'
	];
	// The service page opens to anyone who holds service.read (Creative and Worship guests), and its
	// `next` address with it; a teen's account holds neither.
	const SERVICE = ['/my/schedule/next', '/my/schedule/2027-03-07'];
	// The shared team pages that are not AV kit (flow audit 2026-12-11, package 1).
	const SHARED = [
		'/my/settings',
		'/my/details',
		'/my/chat',
		'/my/news',
		'/my/requests',
		'/my/series',
		'/my/insights',
		'/my/team',
		'/my/team/people',
		// To-dos too, since they are keyed by person (round 2 of the flow audit).
		'/my/todos'
	];

	it('a Creative member gets the Academy, For you, the shoot board and the shared team pages', async () => {
		for (const p of [...ACADEMY, '/my/shoots', ...SHARED, ...SERVICE])
			expect(await open(creativeMember(), p), p).toBe('ok');
		for (const p of CLOSED) expect(await open(creativeMember(), p), p).toBe('redirect');
	});

	it('a Creative leader also gets the shoot board and the social desk', async () => {
		for (const p of [...ACADEMY, '/my/shoots', '/my/social', ...SHARED, ...SERVICE])
			expect(await open(creativeLead(), p), p).toBe('ok');
		// The full rota opens to plan Creative Sundays (flow audit 2026-12-11: the Schedule desks live there).
		expect(await open(creativeLead(), '/my/rota')).toBe('ok');
		for (const p of CLOSED.filter((p) => p !== '/my/rota'))
			expect(await open(creativeLead(), p), p).toBe('redirect');
	});

	it('a teen (youth member or lead) gets the youth desk, the Academy and For you only while the switch is on', async () => {
		for (const who of [youthMember(), youthLead()]) {
			// Switch off: the desk and the Academy stay shut (For you only lists what they may see).
			for (const p of [...ACADEMY.filter((a) => a !== '/my/for-you'), '/my/social'])
				expect(await open(who, p), p).toBe('redirect');
		}
		await youthOn();
		for (const who of [youthMember(), youthLead()]) {
			for (const p of [...ACADEMY, '/my/social']) expect(await open(who, p), p).toBe('ok');
			for (const p of [...CLOSED, ...SERVICE, '/my/shoots'])
				expect(await open(who, p), p).toBe('redirect');
		}
	});

	it('the old grants behave like their team roles', async () => {
		await youthOn();
		for (const p of ['/my/shoots', '/my/learn', '/my/for-you'])
			expect(await open(guest(['creativeLead'], []), p), p).toBe('ok');
		for (const p of ['/my/learn', '/my/for-you', '/my/social'])
			expect(await open(guest([], ['youth:member']), p), p).toBe('ok');
		expect(await open(guest([], ['youth:member']), '/my/shoots')).toBe('redirect');
	});

	it('the worship team, church staff and a volunteer are unchanged', async () => {
		for (const p of ['/my/learn', '/my/for-you', '/my/learn/terms'])
			expect(await open(guest(['worship'], []), p), p).toBe('ok');
		// The glossary is the only new place (M17): the rest of the Academy that stays closed does.
		for (const p of ['/my/learn/paths', '/my/learn/practice', '/my/learn/terms/x'])
			expect(await open(guest(['worship'], []), p), p).toBe('redirect');
		expect(await open(guest(['worship'], []), '/my/shoots')).toBe('redirect');
		expect(await open(guest(['viewer'], []), '/my/learn')).toBe('redirect');
		expect(await open(guest(['viewer'], []), '/my/for-you')).toBe('redirect');
		expect(await open(guest(['viewer'], []), '/my/shoots')).toBe('redirect');
		expect(await open(volunteer(), '/my/shoots')).toBe('ok');
	});

	it('a Creative member off the rota lands on the Academy, with no redirect loop', async () => {
		const to = landingFor({ role: 'guest', roles: creativeMember().roles });
		expect(to).toBe('/my/learn');
		expect(await open(creativeMember(), to)).toBe('ok');
	});
});

describe('courses for people off the rota', () => {
	const slugs = (r: { items: { kind: string; id: string }[] }) =>
		r.items
			.filter((i) => i.kind === 'course')
			.map((i) => i.id.slice(7))
			.sort();

	it('a Creative guest sees the Creative-team courses, not tech, worship or youth ones', async () => {
		for (const who of [creativeMember(), creativeLead()])
			expect(slugs(await call(libraryPage.load, { locals: who }))).toEqual([
				'photo-basics',
				'social-captions'
			]);
	});

	it('a teen sees the youth social course and no other', async () => {
		await youthOn();
		for (const who of [youthMember(), youthLead()])
			expect(slugs(await call(libraryPage.load, { locals: who }))).toEqual(['youth-social-basics']);
	});

	it('a teen may also open Social media 101 and the photo rules, never a tech course', () => {
		const c = (slug: string, job: string | null = null) => ({
			slug,
			meta: { job, lessons: [], questions: [] } as unknown as CourseMeta
		});
		for (const who of [youthMember(), youthLead()]) {
			expect(courseVisibleTo(who.roles, c('social-101'))).toBe(true);
			expect(courseVisibleTo(who.roles, c('church-photo-rules'))).toBe(true);
			expect(courseVisibleTo(who.roles, c('youth-social-approver'))).toBe(true);
			expect(courseVisibleTo(who.roles, c('social-201'))).toBe(false);
			expect(courseVisibleTo(who.roles, c('sound-101', 'sound'))).toBe(false);
			expect(courseVisibleTo(who.roles, c('photo-101', 'photo'))).toBe(false);
		}
		// Worship-only readers do not get them.
		expect(courseVisibleTo(guest(['worship'], []).roles, c('church-photo-rules'))).toBe(false);
	});

	it('worship-only readers still see only the worship course; the team sees every one', async () => {
		expect(slugs(await call(libraryPage.load, { locals: guest(['worship'], []) }))).toEqual([
			'band-and-booth'
		]);
		expect(slugs(await call(libraryPage.load, { locals: volunteer() }))).toHaveLength(5);
	});

	it('the Library lists no guide titles for someone without the guides', async () => {
		const r = await call(libraryPage.load, { locals: youthMember() });
		expect(r.items.some((i: { kind: string }) => i.kind === 'guide')).toBe(false);
		expect(r.sections).toEqual([]);
	});

	it('a course page opens only for its own team (404 otherwise)', async () => {
		await youthOn();
		const page = (who: App.Locals, c: string) =>
			status(call(coursePage.load, { locals: who, params: { course: c } }));
		expect(await page(creativeMember(), 'photo-basics')).toBe('ok');
		expect(await page(creativeMember(), 'social-captions')).toBe('ok');
		expect(await page(creativeMember(), 'booth-basics')).toBe(404);
		expect(await page(creativeMember(), 'band-and-booth')).toBe(404);
		expect(await page(creativeMember(), 'youth-social-basics')).toBe(404);
		expect(await page(youthMember(), 'youth-social-basics')).toBe('ok');
		expect(await page(youthMember(), 'photo-basics')).toBe(404);
		expect(await page(youthMember(), 'social-captions')).toBe(404);
		expect(await page(youthMember(), 'booth-basics')).toBe(404);
		expect(await page(guest(['worship'], []), 'photo-basics')).toBe(404);
		expect(await page(guest(['worship'], []), 'band-and-booth')).toBe('ok');
	});

	it('courseVisibleTo decides by capability, and a course with no slug is worship only', async () => {
		const live = (await liveCourse(env.DB, 'photo-basics'))!;
		expect(courseVisibleTo(creativeLead().roles, live)).toBe(true);
		expect(courseVisibleTo(youthLead().roles, live)).toBe(false);
		expect(courseVisibleTo(creativeLead().roles, { meta: live.meta })).toBe(false);
		expect(await liveCourseFor(env.DB, youthMember().roles, 'photo-basics')).toBeNull();
	});
});

describe('the shoot board for the Creative leader', () => {
	const make = async () => {
		const r = await createShoot(
			env.DB,
			{
				title: 'Sunday photos',
				date: '2026-11-29',
				start: '09:00',
				kind: 'photo',
				needs: 2
			},
			'Sam'
		);
		if (!r.ok) throw new Error('shoot');
		return r.shoot;
	};

	it('a Creative leader reads the board and is offered the leader link; an AV-only volunteer, a teen and the worship team are refused', async () => {
		await make();
		const r = await call(shootsPage.load, { locals: creativeLead(), url: url('/my/shoots') });
		expect(r.canManage).toBe(true);
		expect(r.upcoming).toHaveLength(1);
		// A Creative member reads it (a volunteer one can claim, an off-rota one cannot) but manages nothing.
		const onRota = await call(shootsPage.load, {
			locals: creativeVolunteer(),
			url: url('/my/shoots')
		});
		expect(onRota.canManage).toBe(false);
		expect(onRota.canClaim).toBe(true);
		const offRota = await call(shootsPage.load, {
			locals: creativeMember(),
			url: url('/my/shoots')
		});
		expect(offRota.canManage).toBe(false);
		// Off the rota too since the flow audit (2026-12-11), under their own key (below).
		expect(offRota.canClaim).toBe(true);
		for (const who of [volunteer(), youthMember(), youthLead(), guest(['worship'], [])])
			expect(await status(call(shootsPage.load, { locals: who, url: url('/my/shoots') }))).toBe(
				403
			);
	});

	it('a Creative member off the rota takes a spot under their own key, never a typed name', async () => {
		const s = await make();
		env.DB.raw
			.prepare(
				`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
				 VALUES ('u-guest', 'Riley Guest', 'someone@example.org', 1, '2026-11-01', '2026-11-01')`
			)
			.run();
		const body = new FormData();
		body.set('job', 'photo');
		const done = await call(shootsPage.actions.claim, {
			locals: creativeMember(),
			request: new Request('https://hub.example/my/shoots', { method: 'POST', body }),
			url: url(`/my/shoots?id=${s.id}`)
		});
		expect(done).toEqual({ id: s.id, done: 'claimed' });
		const rows = env.DB.raw
			.prepare(`SELECT person FROM shoot_claims WHERE shoot_id = ? AND archived_at IS NULL`)
			.all(s.id) as { person: string }[];
		expect(rows.map((r) => r.person)).toEqual(['guest:u-guest']);
		// They see it as theirs; a Roster Creative member sees the first name, never the key.
		const mine = await call(shootsPage.load, { locals: creativeMember(), url: url('/my/shoots') });
		expect(mine.mine[0].claims[0]).toMatchObject({ who: 'Riley', mine: true });
		const theirs = await call(shootsPage.load, {
			locals: creativeVolunteer(),
			url: url('/my/shoots')
		});
		const shown = JSON.stringify(theirs.upcoming);
		expect(shown).toContain('"who":"Riley"');
		expect(shown).not.toContain('guest:');
		// The worship team and a teen still cannot take one.
		for (const who of [guest(['worship'], []), youthMember()])
			expect(
				await status(
					call(shootsPage.actions.claim, {
						locals: who,
						request: new Request('https://hub.example/my/shoots', { method: 'POST', body }),
						url: url(`/my/shoots?id=${s.id}`)
					})
				)
			).not.toBe('ok');
	});

	it('only the Creative leader of the team roles may post shoots', () => {
		for (const role of TEAM_ROLES)
			expect(can([role], 'shoots.manage'), role).toBe(role === 'creative:lead');
	});
});

describe('For you for people off the rota', () => {
	it('lists only the kinds their capabilities allow', async () => {
		await make();
		const feed = async (who: App.Locals) => {
			const r = await call(forYouPage.load, { locals: who, url: url('/my/for-you') });
			return new Set(r.items.map((i: { kind: string }) => i.kind));
		};
		// A Creative leader and a Creative member see the new shoot; a teen sees no shoot. None of them
		// sees a rota kind or anything about Sundays.
		expect((await feed(creativeLead())).has('shoot')).toBe(true);
		expect((await feed(creativeMember())).has('shoot')).toBe(true);
		for (const who of [creativeMember(), youthMember(), youthLead()]) {
			const kinds = await feed(who);
			for (const k of ['sunday', 'swap', 'training', 'enquiry', 'fault'])
				expect(kinds.has(k), k).toBe(false);
		}
		for (const who of [youthMember(), youthLead()])
			expect((await feed(who)).has('shoot')).toBe(false);
	});

	it('refuses a role with no notices.read', async () => {
		const r = await status(
			call(forYouPage.load, { locals: guest([], []), url: url('/my/for-you') })
		);
		expect(r).not.toBe('ok');
	});

	async function make() {
		const r = await createShoot(
			env.DB,
			{ title: 'Sunday photos', date: '2026-11-29', start: '09:00', kind: 'photo', needs: 1 },
			'Sam'
		);
		if (!r.ok) throw new Error('shoot');
	}
});
