// Who sees what in the hub search, over the real migrations (node:sqlite) and the fixture rota
// (placeholder names). A volunteer never gets the Roster, contact details or anyone else's
// Sundays; church staff off the rota get no team screens.
import { beforeEach, describe, expect, it } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import type { Snapshot } from '#lib/rota-types.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { seedChecklists } from './checklists.testutil';
import { createAnnouncement } from './announcements';
import { publish, saveDraft } from './documents';
import { saveSharing, saveText } from './profiles';
import { claimShoot, createShoot, setShootStatus } from './shoots';
import {
	buildSearchIndex,
	dedupeByHref,
	pageText,
	SOURCES,
	type SearchSource
} from './search-sources';
import { addDoc, addPage } from './search/seed.testutil';

const TODAY = '2026-11-21';
let db: ReturnType<typeof memoryD1>;

beforeEach(async () => {
	db = memoryD1();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
	await seedChecklists(db);
	await db
		.prepare(
			`INSERT INTO wiki_pages (id, slug, title, summary, area, symptoms, body, position, created_at, updated_at, updated_by)
			 VALUES ('p1', 'troubleshooting/no-sound', 'No sound', 'When the room is quiet.', 'troubleshooting',
			 '["silent speakers"]', 'Intro.\n\n## Check the desk\n\nRaise the master fader.', 0, '2026-11-01', '2026-11-01', 'Import')`
		)
		.run();
});

const index = (roles: AnyRole[], rota: string | null) =>
	buildSearchIndex(db, { roles, rota, today: TODAY });

const kinds = (items: { kind: string }[]) => new Set(items.map((i) => i.kind));
const everything = (items: unknown) => JSON.stringify(items);

describe('buildSearchIndex', () => {
	it('points at the Schedule, Academy and Team places', async () => {
		const { items } = await index(['volunteer', 'av:member'], 'Pat');
		const screens = new Map(items.filter((i) => i.kind === 'screen').map((i) => [i.href, i]));
		expect(screens.get('/my')?.where).toBe('Services');
		expect(screens.get('/my/schedule/next')?.where).toBe('Services');
		expect(screens.get('/my/details')?.where).toBe('Tools');
		expect(screens.get('/my/learn')?.title).toBe('Academy');
		expect(screens.get('/my/learn/library')?.title).toBe('Library');
		expect(screens.get('/my/checklist')?.title).toBe('Checklist');
		const keys = items.filter((i) => i.kind === 'screen').map((i) => i.key);
		expect(keys.filter((k, i) => keys.indexOf(k) !== i)).toEqual([]);
	});

	it('gives a volunteer guides, their own Sundays, checklists and screens, never the Roster', async () => {
		const { items, today } = await index(['volunteer', 'av:member'], 'Pat');
		expect(today).toBe(TODAY);
		const k = kinds(items);
		expect(k.has('fix')).toBe(true);
		expect(k.has('checklist')).toBe(true);
		// The only people a volunteer finds are team directory cards, never the Roster screens.
		const found = items.filter((i) => i.kind === 'person');
		expect(found.length).toBeGreaterThan(0);
		expect(found.every((i) => i.href.startsWith('/my/team/people?who='))).toBe(true);
		// Their own rows only, and no one else's name in them.
		const sundays = items.filter((i) => i.kind === 'sunday');
		expect(sundays.length).toBeGreaterThan(0);
		expect(sundays.every((s) => s.where?.startsWith('You'))).toBe(true);
		expect(everything(sundays)).not.toMatch(/Jordan|Morgan|Robin/);
		// No coordinator screens.
		expect(items.some((i) => i.href.startsWith('/admin'))).toBe(false);
	});

	it('gives a leader people, every Sunday with who is on, and admin screens', async () => {
		const { items } = await index(['coordinator'], 'Sam');
		const k = kinds(items);
		expect(k.has('person')).toBe(true);
		const nov22 = items.find((i) => i.kind === 'sunday' && i.date === '2026-11-22')!;
		expect(nov22.text).toContain('Sound, Traditional: Pat');
		expect(nov22.text).not.toContain('—');
		expect(nov22.href).toBe('/my/schedule?edit=1#week-2026-11-22');
		expect(items.some((i) => i.key === 'screen:/my/schedule?edit=1')).toBe(true);
		expect(items.some((i) => i.key === 'action:schedule')).toBe(true);
	});

	it('opens a job by its name for whoever leads its team, and the forms that add', async () => {
		const found = async (roles: AnyRole[], rota: string | null) =>
			new Map(
				(await index(roles, rota)).items
					.filter((i) => /^\/my\/team\/people\?.*(open|add|newjob)=/.test(i.href))
					.map((i) => [i.title, i.href])
			);
		const av = await found(['coordinator'], 'Sam');
		expect(av.get('Camera')).toBe('/my/team/people?team=av&open=camera');
		expect(av.get('Add a person')).toBe('/my/team/people?team=av&add=1');
		expect(av.get('Add a job')).toBe('/my/team/people?team=av&newjob=1');
		const creative = await found(['volunteer', 'creative:member', 'creative:lead'], 'Jordan');
		expect(creative.get('Photo')).toBe('/my/team/people?team=creative&open=photo');
		expect(creative.has('Camera')).toBe(false);
		expect(creative.get('Add a person')).toBe('/my/team/people?team=creative&add=1');
		for (const roles of [
			['volunteer', 'av:member', 'creative:member'],
			['guest', 'pastor'],
			['guest', 'editor']
		] as AnyRole[][])
			expect([...(await found(roles, null)).keys()], roles.join()).toEqual([]);
	});

	it('opens a setting by its name, and a switch only for whoever may press it', async () => {
		const at = async (roles: AnyRole[]) =>
			(await index(roles, null)).items.map((i) => i.href).filter((h) => h.includes('#'));
		const volunteer = await at(['volunteer', 'av:member']);
		expect(volunteer).toContain('/my/settings#look');
		expect(volunteer).toContain('/my/settings#notifications');
		expect(volunteer.filter((h) => h.startsWith('/admin/'))).toEqual([]);
		const lead = await at(['coordinator']);
		expect(lead).toContain('/admin/switches?show=links#hs-team-chat');
		expect(lead).toContain('/admin/switches#phones');
		// An editor has the links and the words of the site, never the hub's own switches.
		const editor = await at(['guest', 'editor']);
		expect(editor).toContain('/admin/switches?show=links#hs-watch');
		expect(editor).not.toContain('/admin/switches#phones');
	});

	it('never puts an email or phone number in any item, for anyone', async () => {
		for (const roles of [['volunteer'], ['coordinator'], ['admin']] as AnyRole[][]) {
			const all = everything((await index(roles, 'Sam')).items);
			expect(all).not.toMatch(/@example\.com/);
			expect(all).not.toMatch(/Text message/);
		}
	});

	it('keeps shared contact details and typed words out of the people it finds', async () => {
		await saveSharing(db, 'Pat', { showEmail: true, showPhone: true, phone: '555 010 0000' });
		await saveText(db, 'Pat', {
			displayName: 'Patty',
			bio: 'Text me on 555 010 0000',
			does: 'mail pat@example.com',
			fact: ''
		});
		const { items } = await index(['volunteer'], 'Sam');
		const pat = items.find((i) => i.key === 'member:Pat')!;
		expect(pat.title).toBe('Patty Example');
		expect(everything(items)).not.toMatch(/555|@example\.com/);
		// The worship team has the directory since 2026-12-09: same people, still no contacts.
		const worship = (await index(['guest', 'worship'], 'Robin')).items;
		expect(everything(worship)).not.toMatch(/555|@example\.com/);
		// Church staff have no directory.
		expect((await index(['guest', 'viewer'], null)).items.some((i) => i.kind === 'person')).toBe(
			false
		);
	});

	it('gives church staff off the rota guides and pages, no team screens or Sundays', async () => {
		const { items } = await index(['guest', 'viewer'], null);
		const k = kinds(items);
		expect(k.has('guide') || k.has('fix')).toBe(true);
		expect(k.has('sunday')).toBe(false);
		expect(k.has('person')).toBe(false);
		// Their own Settings (text size, dark or light) are open to anyone signed in.
		const mine = items.map((i) => i.href).filter((h) => h.startsWith('/my'));
		expect(mine).toContain('/my/settings#look');
		expect(mine.filter((h) => !h.startsWith('/my/settings#'))).toEqual([]);
		expect(items.some((i) => i.href === '/admin/staff')).toBe(true);
	});

	it('lists the sound desk trainer for the team only, never worship-only or church staff', async () => {
		const desk = (items: { href: string }[]) => items.some((i) => i.href === '/my/learn/desk');
		expect(desk((await index(['volunteer'], 'Jordan Example')).items)).toBe(true);
		expect(desk((await index(['guest', 'worship'], null)).items)).toBe(false);
		expect(desk((await index(['guest', 'worshipLead'], null)).items)).toBe(false);
		expect(desk((await index(['guest', 'viewer'], null)).items)).toBe(false);
	});

	it('sends nobody anything without a role', async () => {
		expect((await index([], null)).items).toEqual([]);
	});

	it('leaves out a source that fails and keeps the rest', async () => {
		const broken: SearchSource = {
			name: 'broken',
			cap: 'guides.read',
			load: async () => {
				throw new Error('boom');
			}
		};
		const { items } = await buildSearchIndex(
			db,
			{ roles: ['volunteer'], rota: 'Pat', today: TODAY },
			[broken, ...SOURCES]
		);
		expect(items.length).toBeGreaterThan(0);
	});

	it('cuts guides into sections with their symptoms as keywords', async () => {
		const { items } = await index(['volunteer'], 'Pat');
		const fix = items.filter((i) => i.key === 'guide:troubleshooting/no-sound');
		expect(fix.map((f) => f.heading ?? null)).toEqual([null, 'Check the desk']);
		expect(fix[0].keywords).toEqual(['silent speakers']);
		expect(fix[1].href).toBe('/wiki/troubleshooting/no-sound#check-the-desk');
	});
});

describe('pageText', () => {
	it('keeps the words and drops addresses, ids, photos and tokens', () => {
		const words = pageText([
			{ type: 'hero', id: 'h1', photo: 'media:abc', title: 'Join the team', href: '/try' },
			{ type: 'text', body: 'Services at {streamTimes} every week', link: 'https://x.test' },
			{ type: 'text', body: 'Watch [our channel](https://www.youtube.com/@x) now' }
		]);
		expect(words).toEqual(['Join the team', 'Services at  every week', 'Watch our channel now']);
	});
});

describe('the news source', () => {
	async function post(title: string, audience: string, live = true) {
		const made = await createAnnouncement(db, title, 'Pat');
		if (!made.ok) throw new Error(made.problem);
		await saveDraft(
			db,
			made.doc.id,
			{ title, body: `About ${title}.`, meta: { audience, pinUntil: null } },
			'Pat'
		);
		if (live) await publish(db, made.doc.id, 'Pat');
		return made.doc.slug;
	}
	it('gives a volunteer only published news meant for them, and editors the write action', async () => {
		const all = await post('Everyone item', 'all');
		await post('Contemporary item', 'Contemporary');
		await post('Draft only', 'all', false);
		// Drew is paused, Traditional only, no jobs.
		const drew = await index(['volunteer'], 'Drew');
		const news = drew.items.filter((i) => i.kind === 'news');
		expect(news.map((i) => i.title)).toEqual(['Everyone item']);
		expect(news[0].href).toBe(`/my/news/${all}`);
		expect(drew.items.some((i) => i.key === 'action:new-announcement')).toBe(false);
		const coord = await index(['coordinator'], 'Pat');
		expect(coord.items.filter((i) => i.kind === 'news')).toHaveLength(2);
		expect(coord.items.some((i) => i.key === 'action:new-announcement')).toBe(true);
	});
});

describe('the shoots source', () => {
	const shoot = async (title: string, date: string, over: Record<string, unknown> = {}) => {
		const r = await createShoot(
			db,
			{
				title,
				date,
				start: '16:30',
				place: 'Sanctuary',
				kind: 'photo',
				needs: 2,
				brief: '- Wide shot',
				...over
			},
			'Pat'
		);
		if (!r.ok) throw new Error(r.problem);
		return r.shoot;
	};
	it('needs its own capability and shows only shoots still ahead, never who holds a spot', async () => {
		expect(SOURCES.find((s) => s.name === 'shoots')?.cap).toBe('shoots.read');
		await shoot('Advent concert', '2026-12-06');
		await shoot('Old shoot', '2026-11-01');
		const gone = await shoot('Archived one', '2026-12-07');
		await setShootStatus(db, gone.id, 'archived', 'Pat');
		const claimed = await shoot('Choir day', '2026-12-13');
		await claimShoot(db, claimed.id, 'Sam', null, TODAY);
		// An AV-only volunteer has no shoots capability (step 7); a Creative member has.
		const av = await index(['volunteer'], 'Pat');
		expect(av.items.some((i) => i.kind === 'shoot' || i.key === 'screen:/my/shoots')).toBe(false);
		const vol = await index(['volunteer', 'creative:member'], 'Pat');
		const found = vol.items.filter((i) => i.kind === 'shoot');
		expect(found.map((i) => i.title)).toEqual(['Advent concert', 'Choir day']);
		expect(found[0].href).toBe('/my/shoots');
		expect(everything(found)).not.toContain('Sam');
		expect(vol.items.some((i) => i.key === 'action:post-shoot')).toBe(false);
		const coord = await index(['coordinator'], 'Pat');
		expect(coord.items.some((i) => i.key === 'action:post-shoot')).toBe(true);
		// Church staff off the rota have no shoots capability.
		const staff = await index(['viewer'], null);
		expect(staff.items.some((i) => i.kind === 'shoot')).toBe(false);
	});
});

describe('palette actions', () => {
	const keys = (items: { key: string }[]) => new Set(items.map((i) => i.key));

	it('gives the team Confirm, For you and the calendar, each from a source with a capability', async () => {
		for (const name of ['my-actions', 'cover-ask', 'look'])
			expect(SOURCES.find((s) => s.name === name)?.cap).toBeTruthy();
		const pat = await index(['volunteer'], 'Pat');
		const k = keys(pat.items);
		expect(k.has('action:for-you')).toBe(true);
		expect(k.has('action:calendar')).toBe(true);
		const confirm = pat.items.find((i) => i.key === 'action:confirm-next')!;
		expect(confirm.href).toBe('/my#answer');
		expect(confirm.where).toBe('Sun, Nov 22, Sound, Traditional');
		// No cover ask for a volunteer.
		expect(k.has('action:ask-cover')).toBe(false);
	});

	it('Confirm moves on to the next Sunday once that day’s services are over', async () => {
		const at = (now: string) =>
			buildSearchIndex(db, {
				roles: ['volunteer'],
				rota: 'Pat',
				today: '2026-11-22',
				now: new Date(now)
			});
		const where = async (now: string) =>
			(await at(now)).items.find((i) => i.key === 'action:confirm-next')?.where ?? '';
		// 10am at church (EST): still Sun, Nov 22. 11pm: the next Sunday Pat serves.
		expect(await where('2026-11-22T15:00:00Z')).toMatch(/^Sun, Nov 22,/);
		const late = await where('2026-11-23T04:00:00Z');
		expect(late).not.toMatch(/Nov 22/);
		expect(late).toMatch(/^\w{3}, \w{3} \d+,/);
	});

	it('drops Confirm once the person has said yes for the slots they hold', async () => {
		await db
			.prepare(
				`INSERT INTO confirmations (person, service_id, slots, at) VALUES ('Pat', '2026-11-22', 'tradSound', '2026-11-21T10:00:00Z')`
			)
			.run();
		const pat = await index(['volunteer'], 'Pat');
		expect(keys(pat.items).has('action:confirm-next')).toBe(false);
	});

	it('gives leaders "Ask someone to cover" the soonest open job', async () => {
		const sam = await index(['coordinator'], 'Sam');
		const ask = sam.items.find((i) => i.key === 'action:ask-cover')!;
		expect(ask.title).toBe('Ask someone to cover Camera, Traditional');
		expect(ask.where).toBe('Sun, Nov 29, the next open job');
		expect(ask.href).toBe('/admin#attn');
		// Church staff read, never edit the rota.
		const staff = await index(['guest', 'viewer'], null);
		expect(keys(staff.items).has('action:ask-cover')).toBe(false);
		expect(keys(staff.items).has('action:for-you')).toBe(false);
	});

	it('gives everyone the look actions as browser runs, not links', async () => {
		const staff = await index(['guest', 'viewer'], null);
		const runs = staff.items.filter((i) => i.run).map((i) => i.run);
		expect(runs).toEqual([
			'theme-dark',
			'theme-light',
			'text-large',
			'text-standard',
			'text-compact'
		]);
	});
});

describe('dedupeByHref', () => {
	const item = (over: Record<string, unknown>) =>
		({
			kind: 'gear',
			key: 'k',
			href: '/my/gear/abc',
			title: 'Main sound board',
			text: '',
			...over
		}) as never;
	it('keeps one row for the same address and title, widening its searched words', () => {
		const out = dedupeByHref([
			item({ keywords: ['x32'] }),
			item({ keywords: ['mixer'] }),
			item({ title: 'Another thing' })
		]);
		expect(out.map((i: { title: string }) => i.title)).toEqual([
			'Main sound board',
			'Another thing'
		]);
		expect((out[0] as { keywords: string[] }).keywords).toEqual(['x32', 'mixer']);
	});
	it('never merges two guide sections or two browser actions', () => {
		const out = dedupeByHref([
			item({ href: '/wiki/a', heading: 'One' }),
			item({ href: '/wiki/a', heading: 'Two' }),
			item({ href: '', run: { kind: 'text-size' } }),
			item({ href: '', run: { kind: 'appearance' } })
		]);
		expect(out).toHaveLength(4);
	});
});

describe('course lessons and checklists in /search.json', () => {
	beforeEach(async () => {
		await addPage(db, {
			slug: 'learn/booth-basics/safety',
			title: 'Booth safety',
			area: 'course',
			body: 'Tape down any cable that crosses a walkway.'
		});
		await addPage(db, {
			slug: 'learn/band-basics/tuning',
			title: 'Tuning before the band',
			area: 'course',
			body: 'Tune the keyboard before the band warms up.'
		});
		// A lesson whose course was never published: nobody reads it in search.
		await addPage(db, {
			slug: 'learn/draft-course/intro',
			title: 'Draft lesson',
			area: 'course',
			body: 'Words of a course that is not live.'
		});
		const quiz = { passMark: 80, questions: [] };
		await addDoc(db, 'course', 'booth-basics', 'Booth basics', '', {
			summary: 'Booth things.',
			level: 'Beginner',
			order: 1,
			lessons: [{ id: 'safety', guide: 'learn/booth-basics/safety', minutes: 5, links: [] }],
			quiz
		});
		await addDoc(db, 'course', 'band-basics', 'Band basics', '', {
			summary: 'Band things.',
			level: 'Beginner',
			order: 2,
			team: 'worship',
			lessons: [{ id: 'tuning', guide: 'learn/band-basics/tuning', minutes: 5, links: [] }],
			quiz
		});
	});

	const lessonHrefs = async (roles: AnyRole[], rota: string | null) =>
		(await index(roles, rota)).items
			.map((i) => i.href)
			.filter((h) => h.startsWith('/wiki/learn/'))
			.map((h) => h.split('#')[0]);

	it('the team reads every live course, never a lesson of a course that is not live', async () => {
		const got = new Set(await lessonHrefs(['volunteer', 'av:member'], 'Jordan'));
		expect(got).toEqual(
			new Set(['/wiki/learn/booth-basics/safety', '/wiki/learn/band-basics/tuning'])
		);
	});

	it('the worship team reads only its own course', async () => {
		expect(new Set(await lessonHrefs(['guest', 'worship'], null))).toEqual(
			new Set(['/wiki/learn/band-basics/tuning'])
		);
	});

	it('church staff and editors read no course lesson', async () => {
		expect(await lessonHrefs(['guest', 'viewer'], null)).toEqual([]);
		expect(await lessonHrefs(['guest', 'editor'], null)).toEqual([]);
	});

	it('checklists only for people who tick or edit them', async () => {
		const has = async (roles: AnyRole[], rota: string | null) =>
			(await index(roles, rota)).items.some((i) => i.kind === 'checklist');
		expect(await has(['volunteer', 'av:member'], 'Jordan')).toBe(true);
		expect(await has(['guest', 'editor'], null)).toBe(true);
		expect(await has(['guest', 'viewer'], null)).toBe(false);
		expect(await has(['guest', 'worship'], null)).toBe(false);
		expect(await has(['guest', 'creative:member'], null)).toBe(false);
	});
});
