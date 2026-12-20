// The Creative leaders' desk (docs/CREATIVE-SPLIT-PLAN.md step 2): each desk writes only its own
// team's cells (a Creative lead never an AV slot or mark, an AV desk never a Photo or Video one),
// the Creative pages are a plain 404 for an AV-only lead, a Creative-only person is offered Photo
// and Video only, swaps stay inside one team, Creative writes reach the Sheet under a Setup C10
// name, and the calendar and health read the Creative rota only. Over the real migrations
// (node:sqlite); nothing reaches a Sheet. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import fixture from '../../../fixtures/snapshot.json';
import type { Person, Service, Snapshot, Training } from '#lib/rota-types.js';
import { tradeProblem } from '#lib/swaps.js';
import { creativeCalendar } from '#lib/creative-calendar.js';
import { creativeHealth } from '#lib/creative-health.js';
import { jobTeam, onRotaFor, slotTeam } from '#lib/rota-teams.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { cellTeam, editActions, OTHER_DESK } from './admin-route';
import { fillCandidates } from './admin-fill';
import { sheetByFor } from './sheet-by';
import type { EditDeps } from './admin-actions';
import { upsertSnapshot } from './db';
import { seedRota } from './rota-seed.testutil.js';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

// Anything that reads cloudflare:workers is imported after the platform above is set.
const { gapActions } = await import('./gap-actions');
const creativePeoplePage =
	await import('../../routes/(admin)/admin/creative/people/+page.server.js');
const creativeSchedule =
	await import('../../routes/(admin)/admin/creative/schedule/+page.server.js');
const creativeEnquiries =
	await import('../../routes/(admin)/admin/creative/enquiries/+page.server.js');
const creativeHealthPage =
	await import('../../routes/(admin)/admin/creative/health/+page.server.js');
const avProfile = await import('../../routes/(admin)/admin/people/[name]/+page.server.js');

const avLead: AnyRole[] = rolesOf('coordinator');
const creativeLead: AnyRole[] = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const admin: AnyRole[] = rolesOf('admin');

const locals = (roles: AnyRole[], rota = 'Pat Kim'): App.Locals => ({
	user: { id: `u-${rota}`, email: 'pat@example.org', name: rota },
	rota,
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = (path: string) => new URL(`https://hub.example${path}`);
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return f;
};
const post = (path: string, o: Record<string, string>) =>
	new Request(url(path), { method: 'POST', body: form(o) });

/** 'ok', a redirect, an HTTP error's status, or a fail()'s status. */
async function outcome(p: () => unknown): Promise<number | string> {
	try {
		const r = (await p()) as { status?: number } | undefined;
		return typeof r?.status === 'number' ? r.status : 'ok';
	} catch (e) {
		if (isRedirect(e)) return `redirect ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, l: App.Locals, path: string, extra: Record<string, unknown> = {}) =>
	fn({ url: url(path), locals: l, depends: () => {}, setHeaders: () => {}, params: {}, ...extra });

// A Sheet call must never happen here: every refusal comes before it.
const noSheet = (): EditDeps => ({
	env: {},
	db: env.DB as unknown as D1Database,
	fetcher: (() => {
		throw new Error('the Sheet was called');
	}) as unknown as typeof fetch,
	refresh: async () => {}
});

beforeEach(() => {
	env.DB = memoryD1();
});

function person(rota: string, over: Partial<Person> = {}): Person {
	return {
		rota,
		full: `${rota} Example`,
		status: 'On rota',
		email: '',
		services: 'Both',
		maxPerMonth: '',
		best: '',
		prefs: { never: '', notRunning: '', with: '', notWith: '', fav: '' },
		until: null,
		colour: '',
		...over
	};
}
function service(id: string, date: string, over: Partial<Service['slots']> = {}): Service {
	return {
		id,
		date,
		special: false,
		note: '',
		slots: {
			tradStream: 'Zed',
			tradSound: 'Zed',
			tradPro: 'Zed',
			tradCamera: 'Zed',
			contSound: 'Zed',
			contPro: 'Zed',
			photo: 'Zed',
			video: 'Zed',
			...over
		},
		away: [],
		standby: '',
		learning: '',
		service: 'Traditional'
	} as Service;
}
const trainedAll = (rota: string): Training =>
	({
		name: `${rota} Example`,
		camera: 'Trained',
		sound: 'Trained',
		pro: 'Trained',
		stream: 'Trained',
		photo: 'Trained',
		video: 'Trained',
		note: ''
	}) as Training;

describe('which desk owns a cell', () => {
	it('Photo and Video are Creative; every other slot, mark and Schedule cell is AV', () => {
		expect(slotTeam('photo')).toBe('creative');
		expect(slotTeam('video')).toBe('creative');
		expect(slotTeam('tradSound')).toBe('av');
		expect(jobTeam('photo')).toBe('creative');
		expect(jobTeam('sound')).toBe('av');
		expect(cellTeam('slot', form({ slot: 'video' }))).toBe('creative');
		expect(cellTeam('training', form({ job: 'camera' }))).toBe('av');
		for (const kind of ['standby', 'learning', 'away', 'note'] as const)
			expect(cellTeam(kind, form({ slot: 'photo', job: 'photo' })), kind).toBe('av');
	});
});

describe('each desk writes only its own cells', () => {
	const creativeEdit = editActions(['slot', 'training'], () => noSheet(), 'creative');
	const avEdit = editActions(['slot', 'training'], () => noSheet(), 'av');

	it('a Creative lead on the Creative desk: an AV slot or AV mark is refused, nothing sent', async () => {
		const l = locals(creativeLead, 'Robin Ash');
		const slot = await creativeEdit.slot({
			request: post('/admin/creative/schedule', {
				id: 's1',
				slot: 'tradSound',
				value: 'Sam Lee',
				expected: ''
			}),
			locals: l,
			url: url('/admin/creative/schedule')
		});
		expect(slot).toMatchObject({ status: 403, data: { message: OTHER_DESK } });
		const mark = await creativeEdit.training({
			request: post('/admin/creative/schedule', {
				name: 'Sam Lee',
				job: 'sound',
				value: 'Trained',
				expected: ''
			}),
			locals: l,
			url: url('/admin/creative/schedule')
		});
		expect(mark).toMatchObject({ status: 403 });
	});

	it('a Creative lead on the AV desk is refused before reading the form', async () => {
		const r = await outcome(() =>
			avEdit.slot({
				request: post('/admin/schedule', { id: 's1', slot: 'photo', value: 'X', expected: '' }),
				locals: locals(creativeLead, 'Robin Ash'),
				url: url('/admin/schedule')
			})
		);
		expect(r).toBe(403);
	});

	it('an AV lead on the AV desk: a Photo or Video slot or mark is refused (it moved desks)', async () => {
		const l = locals(avLead);
		const slot = await avEdit.slot({
			request: post('/admin/schedule', { id: 's1', slot: 'photo', value: 'Sam', expected: '' }),
			locals: l,
			url: url('/admin/schedule')
		});
		expect(slot).toMatchObject({ status: 403, data: { message: OTHER_DESK } });
		const mark = await avEdit.training({
			request: post('/admin/schedule', {
				name: 'Sam',
				job: 'video',
				value: 'Trained',
				expected: ''
			}),
			locals: l,
			url: url('/admin/schedule')
		});
		expect(mark).toMatchObject({ status: 403 });
	});

	it('an AV-only lead cannot use the Creative desk at all (plain 404)', async () => {
		const r = await outcome(() =>
			creativeEdit.slot({
				request: post('/admin/creative/schedule', {
					id: 's1',
					slot: 'photo',
					value: 'X',
					expected: ''
				}),
				locals: locals(avLead),
				url: url('/admin/creative/schedule')
			})
		);
		expect(r).toBe(404);
	});

	it('cover asks: the Creative desk asks only for Photo and Video, the AV desk only for AV jobs', async () => {
		const creativeGap = gapActions(() => noSheet(), 'creative');
		const avGap = gapActions(() => noSheet(), 'av');
		const ask = (slot: string) => ({ id: 's1', slot, person: 'Sam Lee' });
		const c = await creativeGap.ask({
			request: post('/admin/creative', ask('contSound')),
			locals: locals(creativeLead, 'Robin Ash'),
			url: url('/admin/creative')
		});
		expect(c).toMatchObject({ status: 403 });
		const a = await avGap.ask({
			request: post('/admin', ask('video')),
			locals: locals(avLead),
			url: url('/admin')
		});
		expect(a).toMatchObject({ status: 403 });
		const f = await creativeGap.fillNow({
			request: post('/admin/creative', { id: 's1', slot: 'tradPro', person: 'Sam Lee' }),
			locals: locals(creativeLead, 'Robin Ash'),
			url: url('/admin/creative')
		});
		expect(f).toMatchObject({ status: 403 });
	});

	it('Creative People: an AV mark or AV sign-off is refused; an AV profile refuses Photo sign-off', async () => {
		const l = locals(creativeLead, 'Robin Ash');
		const mark = await call(creativePeoplePage.actions.mark, l, '/admin/creative/people', {
			request: post('/admin/creative/people', {
				name: 'Sam Lee',
				job: 'camera',
				value: 'Trained',
				expected: 'Training'
			})
		});
		expect(mark).toMatchObject({ status: 403 });
		const so = await call(creativePeoplePage.actions.signOff, l, '/admin/creative/people', {
			request: post('/admin/creative/people', { name: 'Sam Lee', job: 'sound', step: 'x' })
		});
		expect(so).toMatchObject({ status: 403 });
		await upsertSnapshot(env.DB as unknown as D1Database, structuredClone(fixture) as Snapshot);
		const av = await call(avProfile.actions.signOff, locals(avLead), '/admin/people/Jamie', {
			request: post('/admin/people/Jamie', { job: 'photo', step: 'x' }),
			params: { name: 'Jamie' }
		});
		expect(av).toMatchObject({ status: 403 });
	});

	it('marks only go up on the Creative desk', async () => {
		const r = await call(
			creativePeoplePage.actions.mark,
			locals(creativeLead, 'Robin Ash'),
			'/admin/creative/people',
			{
				request: post('/admin/creative/people', {
					name: 'Sam Lee',
					job: 'photo',
					value: 'Training',
					expected: 'Trained'
				})
			}
		);
		expect(r).toMatchObject({ status: 400 });
	});

	it('a mark sent with the rota name, as the page sends it, lands on the full-name row', async () => {
		await seedRota(env.DB, structuredClone(fixture) as unknown as Snapshot);
		const mark = (name: string) =>
			call(creativePeoplePage.actions.mark, locals(admin, 'Pat'), '/admin/creative/people', {
				request: post('/admin/creative/people', {
					name,
					job: 'video',
					value: 'Training',
					expected: 'Not trained'
				})
			});
		expect(await mark('Sam')).toEqual({ message: 'Saved to the Training tab.' });
		expect(
			await env.DB.prepare(
				`SELECT value FROM creative_marks WHERE name = 'Sam Example' AND job = 'video'`
			).first()
		).toEqual({ value: 'Training' });
		expect(await mark('Nobody')).toMatchObject({ status: 409 });
	});
});

describe('the Creative pages', () => {
	const pages = [
		['/admin/creative/people', creativePeoplePage.load],
		['/admin/creative/schedule', creativeSchedule.load],
		['/admin/creative/enquiries', creativeEnquiries.load],
		['/admin/creative/health', creativeHealthPage.load]
	] as const;

	it('an AV-only lead gets a plain 404 on each, a Creative lead and an admin get in', async () => {
		for (const [path, load] of pages) {
			expect(await outcome(() => call(load, locals(avLead), path)), path).toBe(404);
			// The Creative Schedule sends anyone with the team area on to the full rota's Edit switch
			// (docs/LEADER-PAGES-PLAN.md step 2); its own guard still runs first.
			const inside =
				{
					'/admin/creative/schedule': 'redirect /my/schedule?edit=1',
					'/admin/creative/enquiries': 'redirect /admin/enquiries?team=creative',
					'/admin/creative/people': 'redirect /my/team/people?team=creative&view=roster',
					'/admin/creative/health': 'redirect /admin/report?show=health&team=creative'
				}[path as string] ?? 'ok';
			expect(await outcome(() => call(load, locals(creativeLead, 'Robin Ash'), path)), path).toBe(
				inside
			);
			expect(await outcome(() => call(load, locals(admin), path)), path).toBe(inside);
		}
	});
});

describe('who counts on which rota', () => {
	const creativeOnly = person('Robin Ash', {
		status: 'Off rota',
		creativeRota: true
	} as Partial<Person>);
	const avOnly = person('Sam Lee');

	it('Roster S counts on the Creative side only; Roster C "On rota" on the AV side only', () => {
		expect(onRotaFor(creativeOnly, 'photo')).toBe(true);
		expect(onRotaFor(creativeOnly, 'tradSound')).toBe(false);
		expect(onRotaFor(avOnly, 'video')).toBe(false);
		expect(onRotaFor(avOnly, 'contPro')).toBe(true);
	});

	it('the cover list offers a Creative-only person Photo and Video, never an AV job', () => {
		const out = fillCandidates(
			[service('a', '2026-12-13', { photo: '', tradSound: '' })],
			[creativeOnly, avOnly],
			[trainedAll('Robin Ash'), trainedAll('Sam Lee')],
			4,
			new Map(),
			// A Photo or Video cell is open only when a cover search names it.
			new Set(['a:photo'])
		);
		const names = (slot: string) =>
			out.find((s) => s.slot === slot)?.candidates.map((c) => c.name) ?? [];
		expect(names('photo')).toEqual(['Robin Ash']);
		expect(names('tradSound')).toEqual(['Sam Lee']);
	});

	it('a swap stays inside one team and between holders on that rota', () => {
		const rows = [
			service('a', '2026-12-13', { photo: 'Robin Ash', tradSound: 'Sam Lee' }),
			service('b', '2026-12-20', { photo: 'Sam Lee' })
		];
		const facts = {
			rows,
			people: [creativeOnly, avOnly],
			training: [trainedAll('Robin Ash'), trainedAll('Sam Lee')]
		};
		expect(
			tradeProblem(
				facts,
				{ person: 'Robin Ash', serviceId: 'a', slot: 'photo' },
				{ person: 'Sam Lee', serviceId: 'a', slot: 'tradSound' }
			)
		).toBe('other-team');
		// Sam holds a Photo but is not on the Creative rota: no Photo swap with him either.
		expect(
			tradeProblem(
				facts,
				{ person: 'Robin Ash', serviceId: 'a', slot: 'photo' },
				{ person: 'Sam Lee', serviceId: 'b', slot: 'photo' }
			)
		).not.toBeNull();
	});
});

describe('the Sheet name for a Creative write', () => {
	const setup = (coordinators: string) =>
		env.DB.raw
			.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('setup', ?)`)
			.run(JSON.stringify({ coordinators }));

	it('the lead themself when Setup C10 names them, else the first C10 name, else none', async () => {
		const db = env.DB as unknown as D1Database;
		expect(await sheetByFor(db, 'Robin Ash')).toBeNull();
		setup('Jordan Bell, Pat Kim');
		expect((await sheetByFor(db, 'Pat Kim'))?.toLowerCase()).toBe('pat kim');
		expect((await sheetByFor(db, 'Robin Ash'))?.toLowerCase()).toBe('jordan bell');
		expect((await sheetByFor(db, null))?.toLowerCase()).toBe('jordan bell');
	});
});

describe('calendar and health', () => {
	it('one list, soonest first: Sundays with Photo and Video, shoots and Creative events', () => {
		const items = creativeCalendar(
			[service('a', '2026-12-13', { photo: '', video: 'Robin Ash' })],
			[
				{
					id: 'sh1',
					date: '2026-12-10',
					start: '18:00',
					title: 'Advent evening',
					place: 'Hall',
					needs: 2,
					status: 'open',
					claims: []
				}
			],
			[{ id: 'e1', date: '2026-12-20', start: '10:00', title: 'Carols', roles: [] }],
			'2026-12-06',
			'2027-01-31'
		);
		expect(items.map((i) => i.kind)).toEqual(['shoot', 'sunday', 'event']);
		expect(items.find((i) => i.kind === 'sunday')?.open).toBe(true);
	});

	it('health counts only Creative rota people and Photo and Video Sundays', () => {
		const h = creativeHealth(
			[
				service('a', '2026-11-01', { photo: 'Robin Ash', video: 'Sam Lee' }),
				service('b', '2026-12-13', { photo: 'Robin Ash' })
			],
			[
				person('Robin Ash', { status: 'Off rota', creativeRota: true } as Partial<Person>),
				person('Sam Lee')
			],
			[trainedAll('Robin Ash')],
			'2026-12-06',
			'2025-12-07'
		);
		expect(h.people.map((p) => p.rota)).toEqual(['Robin Ash']);
		expect(h.people[0]).toMatchObject({ served: 1, ahead: 1 });
		expect(h.bench.map((b) => [b.job, b.trained])).toEqual([
			['photo', 1],
			['video', 1]
		]);
	});
});

// The one rota page (2026-12-09): the full rota's Edit switch mounts the Schedule's own actions,
// routed to the cell's desk (bothDesksActions). It never widens who may write.
describe('the full rota edits through the desks', () => {
	const volunteer: AnyRole[] = rolesOf('volunteer');

	it('streams the Schedule desk only to someone who may change the rota', async () => {
		const rotaPage = await import('../../routes/(team)/my/schedule/+page.server.js');
		const vol = await call(rotaPage.load, locals(volunteer, 'Sam Lee'), '/my/schedule');
		expect(vol.desk).toBeNull();
		const lead = await call(rotaPage.load, locals(avLead, 'Pat Kim'), '/my/schedule');
		expect(lead.desk).toBeInstanceOf(Promise);
		expect((await lead.desk).desk).toBe('av');
		const creative = await call(rotaPage.load, locals(creativeLead, 'Robin Ash'), '/my/schedule');
		expect((await creative.desk).desk).toBe('creative');
	});

	it('a volunteer is refused, and each cell goes to its own desk', async () => {
		const { actions } = await import('../../routes/(team)/my/schedule/+page.server.js');
		const send = (roles: AnyRole[], who: string, slot: string) =>
			outcome(() =>
				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				(actions as any).slot({
					request: post('/my/schedule', { id: 's1', slot, value: 'X', expected: '' }),
					locals: locals(roles, who),
					url: url('/my/schedule')
				} as never)
			);
		expect(await send(volunteer, 'Sam Lee', 'tradSound')).toBe(403);
		expect(await send(volunteer, 'Sam Lee', 'photo')).not.toBe('ok');
		// A Creative lead's AV cell goes to the AV desk, which refuses them.
		expect(await send(creativeLead, 'Robin Ash', 'tradSound')).toBe(403);
		// An AV lead's Photo cell goes to the Creative desk, which is a 404 for them.
		expect(await send(avLead, 'Pat Kim', 'photo')).toBe(404);
	});
});

describe('the one Enquiries board (docs/LEADER-PAGES-PLAN.md step 3)', () => {
	it('shows the desk asked for when allowed, else the workspace, else the first desk', async () => {
		const { boardDesk } = await import('./enquiry-board');
		expect(boardDesk(admin, 'creative', 'av')).toBe('creative');
		expect(boardDesk(admin, null, 'creative')).toBe('creative');
		expect(boardDesk(admin, null, undefined)).toBe('av');
		// Nobody reads a desk they may not, whatever the address asks.
		expect(boardDesk(avLead, 'creative', undefined)).toBe('av');
		expect(boardDesk(creativeLead, 'av', undefined)).toBe('creative');
		expect(boardDesk(rolesOf('volunteer'), 'av', undefined)).toBeNull();
	});
});
