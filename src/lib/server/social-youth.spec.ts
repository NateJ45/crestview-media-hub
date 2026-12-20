// The youth account over the real migrations (node:sqlite): the switch (404 everywhere while off),
// who may do what on a youth card, the youth safe-to-post refusals, platform per account, the
// youth grants and the youth lists. Placeholder names and pictures throughout.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { DEFAULT_SOCIAL_LISTS, defaultItems } from '#lib/social-lists.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { accessFor, can, landingFor } from './access';
import { saveHubSettings } from './hub-settings';
import { createMedia } from './media';
import { linkPerson, markMinor, saveConsent } from './minors';
import { grantRole, grantsFor } from './role-grants';
import { addPost, getPost, listWeek, savePost } from './social';
import {
	askForCheck,
	moveYouthPost,
	needsChange,
	setPeopleChecked,
	takeDown,
	youthSafety
} from './social-youth';

const env: { DB: ReturnType<typeof memoryD1>; MEDIA: R2Bucket; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	MEDIA: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const boardPage = await import('../../routes/(team)/my/social/+page.server.js');
const postPage = await import('../../routes/(team)/my/social/[id]/+page.server.js');
const listsPage = await import('../../routes/(admin)/admin/content/social/+page.server.js');
const wordsPage = await import('../../routes/(admin)/admin/content/+page.server.js');
const listsLayout =
	await import('../../routes/(admin)/admin/content/social/[list]/+layout.server.js');
const contentLayout = await import('../../routes/(admin)/admin/content/+layout.server.js');
const listPage = await import('../../routes/(admin)/admin/content/social/[list]/+page.server.js');
const rolesPage = await import('../../routes/(admin)/admin/people/roles/+page.server.js');
const teamLayout = await import('../../routes/(team)/+layout.server.js');

const NOW = new Date('2026-12-02T12:00:00Z');
const WEEK = '2026-11-30';

function memoryR2() {
	const store = new Map<string, unknown>();
	return {
		async put(key: string, bytes: unknown) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			return store.get(key) ?? null;
		},
		async delete(keys: string | string[]) {
			for (const k of [keys].flat()) store.delete(k);
		}
	} as unknown as R2Bucket;
}
function png(): Uint8Array {
	const b = new Uint8Array(33);
	b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
	const v = new DataView(b.buffer);
	v.setUint32(16, 1200);
	v.setUint32(20, 800);
	return b;
}
const picture = async (fields: Record<string, unknown> = {}) => {
	const r = await createMedia(
		db,
		env.MEDIA,
		{
			name: 'placeholder.png',
			files: [{ width: 1200, bytes: png(), mime: 'image/png' }],
			fields: { alt: 'A placeholder picture', releaseOnFile: true, releaseBy: 'Pat', ...fields }
		},
		'Pat',
		NOW
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
};

let db: ReturnType<typeof memoryD1>;
const switchOn = () =>
	saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, youthAccount: true }, 'On for the test', 'Pat');
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = env.DB = memoryD1();
	env.MEDIA = memoryR2();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});
afterEach(() => vi.useRealTimers());

const locals = (roles: AnyRole[], rota = 'Sam Placeholder'): App.Locals => ({
	user: { id: 'u1', email: 'sam@example.com', name: rota },
	rota,
	role: roles[0] as App.Locals['role'],
	roles,
	shared: false,
	onRota: roles[0] === 'volunteer'
});
const creator = locals(['guest', 'youth:member'], 'Jordan');
const approver = locals(['guest', 'youth:lead'], 'Pat');
const lead = locals(['volunteer', 'creativeLead'], 'Lee');
const volunteer = locals(['volunteer', 'creative:member'], 'Sam');
const coordinator = locals(['coordinator', 'coordinator'], 'Alex');
const admin = locals(['admin'], 'Admin');

const urlOf = (path = '/my/social?account=youth') => new URL(`https://hub.example${path}`);
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/my/social', { method: 'POST', body: f });
};
/** The social lists a person is given on Website and words (the old Social lists page's rows). */
const socialRows = async (l: App.Locals) =>
	(
		(await (wordsPage.load as Any)(ev({ locals: l, url: urlOf('/admin/content') }))) as {
			wordRows: { kind: string; id: string }[];
		}
	).wordRows
		.filter((r) => r.kind === 'social')
		.map((r) => r.id.replace(/^social-/, ''));

async function status(run: () => unknown): Promise<number | 'ok'> {
	try {
		await run();
		return 'ok';
	} catch (e) {
		if (isHttpError(e)) return e.status;
		if (isRedirect(e)) return e.status;
		throw e;
	}
}
const ev = (o: Record<string, unknown>) => o as never;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = (e: never) => Promise<any>;

const youthIdea = async (title = 'Youth night recap', platform = 'both') => {
	const r = await addPost(
		db,
		WEEK,
		{ title, format: 'photo-dump', platform, day: '2026-12-03' },
		'Jordan Placeholder',
		NOW,
		'youth'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.post;
};
const tickAll = async (id: string) => {
	const { tickStep } = await import('./social');
	for (const s of DEFAULT_SOCIAL_LISTS.youthCheck) await tickStep(db, id, s.id, true, 'Jordan');
};
/** A card at Being made, every line ticked and the people checked, ready for an approver. */
const readyToApprove = async () => {
	const p = await youthIdea();
	await moveYouthPost(db, p.id, 'making', 'Jordan', false);
	await tickAll(p.id);
	await setPeopleChecked(db, p.id, true, 'Pat');
	return p;
};

describe('the switch is off', () => {
	it('404s the youth board, a youth card and the youth lists, and gives a youth-only person nothing', async () => {
		await switchOn();
		const card = await youthIdea();
		await saveHubSettings(db, HUB_SETTINGS_DEFAULTS, 'Off again', 'Pat');
		for (const who of [coordinator, admin, approver]) {
			expect(
				await status(() => (boardPage.load as Any)(ev({ locals: who, url: urlOf(), depends() {} })))
			).toBe(404);
			expect(
				await status(() =>
					(postPage.load as Any)(
						ev({ locals: who, url: urlOf(), params: { id: card.id }, depends() {} })
					)
				)
			).toBe(404);
		}
		// A youth-only person falls through to the Main rule: no social.read, so a 403.
		expect(
			await status(() =>
				(boardPage.load as Any)(ev({ locals: creator, url: urlOf('/my/social'), depends() {} }))
			)
		).toBe(403);
		// Every youth action 404s too.
		for (const [fn, o] of [
			['add', { title: 'x', format: 'quote', account: 'youth', week: WEEK }],
			['move', { id: card.id, stage: 'making' }],
			['take', { id: card.id }],
			['askCheck', { id: card.id }],
			['peopleChecked', { id: card.id, on: 'on' }]
		] as const) {
			expect(
				await status(() =>
					(boardPage.actions as never as Record<string, (e: never) => unknown>)[fn](
						ev({ locals: admin, url: urlOf(), request: form(o) })
					)
				),
				fn
			).toBe(404);
		}
		// The youth lists: not in the index, 404 on their own route, Main lists unaffected.
		const index = await socialRows(admin);
		expect(index).not.toContain('youth-check');
		expect(index).toHaveLength(11);
		expect(
			await status(() =>
				(listPage.load as Any)(
					ev({
						locals: admin,
						url: urlOf('/admin/content/social/youth-check'),
						params: { list: 'youth-check' }
					})
				)
			)
		).toBe(404);
		expect(
			await status(() =>
				listPage.actions.save(
					ev({
						locals: admin,
						url: urlOf(),
						params: { list: 'youth-check' },
						request: form({ items: '[]', note: 'x' })
					})
				)
			)
		).toBe(404);
	});

	it('hides the youth grant choices and refuses to grant them, but only then', async () => {
		const off = await (rolesPage.load as Any)(
			ev({ locals: admin, url: urlOf('/admin/people/roles'), depends() {} })
		);
		expect(off.youthOn).toBe(false);
		expect(
			await grantRole(db, { subject: 'Jordan', kind: 'rota', role: 'youthCreator' }, 'Admin')
		).toEqual({
			ok: false,
			reason: 'youth-off'
		});
		expect(
			await grantRole(db, { subject: 'Jordan', kind: 'rota', role: 'creativeLead' }, 'Admin')
		).toMatchObject({
			ok: true
		});
		const refused = await rolesPage.actions.add(
			ev({
				locals: admin,
				url: urlOf(),
				request: form({
					name: 'Taylor Placeholder',
					email: 'taylor@example.com',
					give: 'youth:lead'
				})
			})
		);
		expect(refused).toMatchObject({ status: 400 });
		await switchOn();
		const on = await (rolesPage.load as Any)(
			ev({ locals: admin, url: urlOf('/admin/people/roles'), depends() {} })
		);
		expect(on.youthOn).toBe(true);
		expect(
			await grantRole(db, { subject: 'Jordan', kind: 'rota', role: 'youthCreator' }, 'Admin')
		).toMatchObject({
			ok: true
		});
		expect(await grantsFor(db, { rota: 'Jordan', email: '' })).toContain('youthCreator');
	});

	it('an old youth grant with the switch off holds no role, and the layout sends it on without an error', async () => {
		// Stricter than before step 6, on purpose: the raw youthCreator string used to reach
		// social.youth.make, notices and tours even with the switch off. Now it reaches nothing.
		const a = accessFor({
			email: 'jordan@example.com',
			person: null,
			coordinatorsText: '',
			adminEmailsText: '',
			grants: ['youthCreator', 'youthApprover'],
			youthOn: false
		})!;
		expect(a.roles).toEqual(['guest']);
		for (const cap of [
			'social.youth.make',
			'social.youth.approve',
			'teams.lead',
			'notices.read'
		] as const)
			expect(can(a.roles, cap), cap).toBe(false);
		// A raw youth string in a role list brings no youth team role back either.
		expect(can(['guest', 'youthCreator'], 'social.youth.make')).toBe(false);
		const l = locals(a.roles as AnyRole[], 'Jordan');
		let to = '';
		let threw = '';
		try {
			await (teamLayout.load as Any)(
				ev({ locals: l, url: urlOf('/my/social'), setHeaders() {}, depends() {} })
			);
		} catch (e) {
			to = (e as { location?: string }).location ?? '';
			threw = isHttpError(e) ? `http ${e.status}` : '';
		}
		// A redirect (303), never an http error or an unexpected throw.
		expect(threw).toBe('');
		expect(to).toBe('/welcome');
		// And the welcome page itself opens for them: no loop, no 403.
		let again = '';
		try {
			await (teamLayout.load as Any)(
				ev({ locals: l, url: urlOf('/welcome'), setHeaders() {}, depends() {} })
			);
		} catch (e) {
			again = isHttpError(e)
				? `http ${e.status}`
				: `thrown ${(e as { location?: string }).location}`;
		}
		expect(again).toBe('');
	});

	it('sends a youth guest to /welcome, not back to a page they cannot open', async () => {
		expect(landingFor({ role: 'guest', roles: ['guest', 'youth:member'] })).toBe(
			'/my/social?account=youth'
		);
		expect(landingFor({ role: 'volunteer', roles: ['volunteer', 'youth:member'] })).toBe('/my');
		expect(landingFor({ role: 'guest', roles: ['guest', 'creative:lead'] })).toBe('/my/social');
		const run = (u: string) =>
			status(() =>
				(teamLayout.load as Any)(
					ev({ locals: creator, url: urlOf(u), setHeaders() {}, depends() {} })
				)
			);
		expect(await run('/my/social')).toBe(303);
		let to = '';
		try {
			await (teamLayout.load as Any)(
				ev({ locals: creator, url: urlOf('/my/social'), setHeaders() {}, depends() {} })
			);
		} catch (e) {
			to = (e as { location?: string }).location ?? '';
		}
		expect(to).toBe('/welcome');
		// Anything else a youth guest opens goes to the same place, never in a loop.
		try {
			await (teamLayout.load as Any)(
				ev({ locals: creator, url: urlOf('/my/learn'), setHeaders() {}, depends() {} })
			);
		} catch (e) {
			to = (e as { location?: string }).location ?? '';
		}
		expect(to).toBe('/welcome');
	});
});

describe('the content folder with the switch off', () => {
	it('is closed to a youth approver', async () => {
		for (const p of ['/admin/content/social', '/admin/content/social/youth-check'])
			expect(
				await status(() =>
					(contentLayout.load as Any)(ev({ locals: approver, url: urlOf(p), depends() {} }))
				)
			).toBe(403);
	});
});

describe('the switch is on', () => {
	beforeEach(switchOn);

	it('sends an approver from the old address to the youth lists, and keeps Website and words closed', async () => {
		let to = '';
		try {
			await (listsPage.load as Any)(ev({ locals: approver, url: urlOf('/admin/content/social') }));
		} catch (e) {
			to = (e as { location?: string }).location ?? '';
		}
		expect(to).toBe('/admin/content/social/youth-check');
		for (const who of [approver, creator])
			expect(
				await status(() =>
					(wordsPage.load as Any)(ev({ locals: who, url: urlOf('/admin/content') }))
				)
			).toBe(403);
	});

	it('opens the content folder to an approver at the youth lists alone, with none of its rows', async () => {
		const open = (who: App.Locals, path: string) =>
			(contentLayout.load as Any)(ev({ locals: who, url: urlOf(path), depends() {} }));
		for (const p of ['', '/youth-check', '/youth-hooks', '/youth-worry'])
			expect(await open(approver, `/admin/content/social${p}`), p).toEqual({
				contentGroups: [],
				contentTotal: 0
			});
		for (const p of ['', '/social/hooks', '/social/clips', '/jobs', '/settings', '/minor-words'])
			expect(await status(() => open(approver, `/admin/content${p}`)), p).toBe(403);
		for (const who of [creator, volunteer])
			expect(await status(() => open(who, '/admin/content/social/youth-check'))).toBe(403);
		// Someone who has the list already keeps its rows there.
		expect((await open(admin, '/admin/content/social')).contentTotal).toBeGreaterThan(0);
		// And saving a youth list works for them, where a main list is refused.
		const save = (list: 'youth-check' | 'hooks') =>
			(listPage.actions as unknown as Record<string, Any>).save(
				ev({
					locals: approver,
					url: urlOf(`/admin/content/social/${list}`),
					params: { list },
					request: form({ items: JSON.stringify(defaultItems(list)), note: 'Checked' })
				})
			);
		expect((await save('youth-check')).message).toBeTruthy();
		expect(await status(() => save('hooks'))).toBe(403);
	});

	it('shows the youth lists to an approver and keeps Main lists to social.manage', async () => {
		expect(await socialRows(admin)).toHaveLength(14);
		const pane = await (listsLayout.load as Any)(
			ev({ locals: approver, url: urlOf('/admin/content/social/youth-check') })
		);
		expect(pane.pane.map((l: { key: string }) => l.key)).toEqual([
			'youth-check',
			'youth-hooks',
			'youth-worry'
		]);
		const youthList = await (listPage.load as Any)(
			ev({ locals: approver, url: urlOf(), params: { list: 'youth-check' } })
		);
		expect(youthList.items.map((i: { id: string }) => i.id)).toContain('ycheck-location');
		// An approver cannot edit a Main list; a creator cannot edit any list; the lead no youth list.
		expect(
			await status(() =>
				(listPage.load as Any)(ev({ locals: approver, url: urlOf(), params: { list: 'hooks' } }))
			)
		).toBe(403);
		expect(
			await status(() =>
				(listPage.load as Any)(
					ev({ locals: creator, url: urlOf(), params: { list: 'youth-check' } })
				)
			)
		).toBe(403);
		expect(
			await status(() =>
				(listPage.load as Any)(ev({ locals: lead, url: urlOf(), params: { list: 'youth-check' } }))
			)
		).toBe(403);
		expect(
			await status(() =>
				(listPage.load as Any)(ev({ locals: lead, url: urlOf(), params: { list: 'hooks' } }))
			)
		).toBe('ok');
	});

	it('saves an edited youth list and reads it back on the card', async () => {
		const r = await listPage.actions.publish(
			ev({
				locals: approver,
				url: urlOf(),
				params: { list: 'youth-check' },
				request: form({
					items: JSON.stringify([{ id: 'only-one', text: 'One line', hint: '' }]),
					note: 'Shortened for the test'
				})
			})
		);
		expect(r).toMatchObject({ message: expect.stringMatching(/Published/) });
		const p = await youthIdea();
		const data = await (postPage.load as Any)(
			ev({ locals: creator, url: urlOf(), params: { id: p.id }, depends() {} })
		);
		expect(data.steps).toEqual([{ id: 'only-one', text: 'One line', hint: '' }]);
	});

	it('opens the Youth board for a youth creator and gives the data the page needs', async () => {
		const p = await youthIdea();
		await addPost(db, WEEK, { title: 'Main one', format: 'quote' }, 'Sam', NOW);
		const d = await (boardPage.load as Any)(
			ev({ locals: creator, url: urlOf('/my/social?account=youth&week=' + WEEK), depends() {} })
		);
		expect(d).toMatchObject({
			account: 'youth',
			youthOn: true,
			canYouthMake: true,
			canYouthApprove: false,
			canMain: false,
			canManage: false
		});
		expect(d.posts.map((x: { id: string }) => x.id)).toEqual([p.id]);
		expect(d.platforms.map((x: { key: string }) => x.key)).toEqual(['both', 'instagram', 'tiktok']);
		expect(d.youthLists!.check.length).toBeGreaterThan(5);
		expect(d.clips).toEqual([]);
		expect(d.sermon).toBeNull();
		// With no ?account= a youth-only person lands on the Youth board.
		const dflt = await (boardPage.load as Any)(
			ev({ locals: creator, url: urlOf('/my/social?week=' + WEEK), depends() {} })
		);
		expect(dflt.account).toBe('youth');
		// A volunteer's default is Main, and Main never shows the youth card.
		const main = await (boardPage.load as Any)(
			ev({ locals: volunteer, url: urlOf('/my/social?week=' + WEEK), depends() {} })
		);
		expect(main).toMatchObject({ account: 'main', canYouthMake: false });
		expect(main.posts.map((x: { title: string }) => x.title)).toEqual(['Main one']);
		expect(main.platforms.map((x: { key: string }) => x.key)).toEqual([
			'both',
			'instagram',
			'facebook'
		]);
		expect(await listWeek(db, WEEK)).toHaveLength(1);
		expect(await listWeek(db, WEEK, 'youth')).toHaveLength(1);
	});

	it('refuses the wrong account: youth needs youth.make, Main needs social.read', async () => {
		const p = await youthIdea();
		const main = await addPost(db, WEEK, { title: 'Main card', format: 'quote' }, 'Sam', NOW);
		if (!main.ok) throw new Error('add');
		// A volunteer (social.read, no youth capability) cannot open the youth board or card.
		expect(
			await status(() =>
				(boardPage.load as Any)(ev({ locals: volunteer, url: urlOf(), depends() {} }))
			)
		).toBe(403);
		expect(
			await status(() =>
				(postPage.load as Any)(
					ev({ locals: volunteer, url: urlOf(), params: { id: p.id }, depends() {} })
				)
			)
		).toBe(403);
		expect(
			await status(() => (boardPage.load as Any)(ev({ locals: lead, url: urlOf(), depends() {} })))
		).toBe(403);
		// A youth creator cannot open the Main board (?account=main) or a Main card.
		expect(
			await status(() =>
				(boardPage.load as Any)(
					ev({ locals: creator, url: urlOf('/my/social?account=main'), depends() {} })
				)
			)
		).toBe(403);
		expect(
			await status(() =>
				(postPage.load as Any)(
					ev({ locals: creator, url: urlOf(), params: { id: main.post.id }, depends() {} })
				)
			)
		).toBe(403);
		for (const act of ['save', 'tick', 'move', 'take', 'carry', 'archive'] as const) {
			expect(
				await status(() =>
					(postPage.actions as never as Record<string, (e: never) => unknown>)[act](
						ev({
							locals: creator,
							url: urlOf(),
							params: { id: main.post.id },
							request: form({ to: 'making', step: 'x' })
						})
					)
				),
				act
			).toBe(403);
		}
		// A coordinator (make, not approve) opens both.
		expect(
			await status(() =>
				(postPage.load as Any)(
					ev({ locals: coordinator, url: urlOf(), params: { id: p.id }, depends() {} })
				)
			)
		).toBe('ok');
	});

	it('lets a creator add and make, but never approve, post, take down, carry or archive', async () => {
		const added = await boardPage.actions.add(
			ev({
				locals: creator,
				url: urlOf(),
				request: form({
					title: 'Recap',
					format: 'photo-dump',
					account: 'youth',
					platform: 'tiktok',
					week: WEEK
				})
			})
		);
		const id = (added as { added: string }).added;
		expect(await getPost(db, id)).toMatchObject({ account: 'youth', platform: 'tiktok' });
		// Facebook is refused on the youth account; TikTok is refused on Main.
		expect(
			await boardPage.actions.add(
				ev({
					locals: creator,
					url: urlOf(),
					request: form({
						title: 'x',
						format: 'quote',
						account: 'youth',
						platform: 'facebook',
						week: WEEK
					})
				})
			)
		).toMatchObject({ status: 400 });
		expect(
			await boardPage.actions.add(
				ev({
					locals: volunteer,
					url: urlOf(),
					request: form({ title: 'x', format: 'quote', platform: 'tiktok', week: WEEK })
				})
			)
		).toMatchObject({ status: 400 });
		// A creator cannot add to Main.
		expect(
			await status(() =>
				boardPage.actions.add(
					ev({
						locals: creator,
						url: urlOf(),
						request: form({ title: 'x', format: 'quote', week: WEEK })
					})
				)
			)
		).toBe(403);
		await boardPage.actions.take(ev({ locals: creator, url: urlOf(), request: form({ id }) }));
		expect((await getPost(db, id))!).toMatchObject({ state: 'making', maker: 'Jordan' });
		const ready = await boardPage.actions.move(
			ev({ locals: creator, url: urlOf(), request: form({ id, stage: 'ready' }) })
		);
		expect(ready).toMatchObject({
			status: 400,
			data: { message: expect.stringMatching(/adult approver/) }
		});
		for (const act of ['carry', 'archive'] as const) {
			expect(
				await status(() =>
					boardPage.actions[act](ev({ locals: creator, url: urlOf(), request: form({ id }) }))
				),
				act
			).toBe(403);
		}
		for (const act of ['needsChange', 'peopleChecked', 'takeDown'] as const) {
			expect(
				await status(() =>
					boardPage.actions[act](
						ev({
							locals: creator,
							url: urlOf(),
							request: form({ id, note: 'x', reason: 'mistake' })
						})
					)
				),
				act
			).toBe(403);
		}
		expect(
			await boardPage.actions.askCheck(ev({ locals: creator, url: urlOf(), request: form({ id }) }))
		).toEqual({ checkAsked: true });
		const d = await (boardPage.load as Any)(
			ev({ locals: approver, url: urlOf('/my/social?account=youth&week=' + WEEK), depends() {} })
		);
		expect(d.waitingForCheck).toEqual([{ id, title: 'Recap', by: 'Jordan' }]);
		expect(d.canYouthApprove).toBe(true);
	});

	it('walks a card through the approval and the take-down', async () => {
		const p = await readyToApprove();
		const move = (to: string, who = approver) =>
			postPage.actions.move(
				ev({ locals: who, url: urlOf(), params: { id: p.id }, request: form({ to }) })
			);
		expect(await askForCheck(db, p.id, 'Jordan')).toMatchObject({ ok: true });
		expect(await move('ready')).toMatchObject({ moved: 'ready' });
		expect((await getPost(db, p.id))!).toMatchObject({ approvedBy: 'Pat' });
		// A creator cannot post it, an approver can; the card then can be marked taken down once.
		expect(await move('posted', creator)).toMatchObject({ status: 400 });
		expect(await move('posted')).toMatchObject({ moved: 'posted' });
		const down = (who: App.Locals) =>
			postPage.actions.takeDown(
				ev({
					locals: who,
					url: urlOf(),
					params: { id: p.id },
					request: form({ reason: 'asked-parent' })
				})
			);
		expect(await status(() => down(creator))).toBe(403);
		expect(await down(approver)).toEqual({ takenDown: true });
		expect((await getPost(db, p.id))!).toMatchObject({
			state: 'posted',
			takenDownBy: 'Pat',
			takenDownReason: 'asked-parent'
		});
		expect(await down(approver)).toMatchObject({ status: 400 });
		const card = await (postPage.load as Any)(
			ev({ locals: approver, url: urlOf(), params: { id: p.id }, depends() {} })
		);
		expect(card.post.takenDown).toMatchObject({ by: 'Pat', reason: 'asked-parent' });
	});

	it('keeps the sermon panel, clips and shoot drafting to Main', async () => {
		const p = await youthIdea();
		expect(
			await status(() =>
				boardPage.actions.setSermon(
					ev({
						locals: creator,
						url: urlOf(),
						request: form({ link: 'https://example.com/s', week: WEEK })
					})
				)
			)
		).toBe(403);
		const shoot = await postPage.actions.shoot(
			ev({
				locals: admin,
				url: urlOf(),
				params: { id: p.id },
				request: form({ title: 'Shoot', date: '2026-12-05', kind: 'photo', needs: '1', brief: 'x' })
			})
		);
		expect(shoot).toMatchObject({ status: 400 });
		expect((await getPost(db, p.id))!.shootId).toBeNull();
	});
});

describe('youth safe to post', () => {
	beforeEach(switchOn);

	it('needs the checklist, then the people check, before Ready', async () => {
		const p = await youthIdea();
		await moveYouthPost(db, p.id, 'making', 'Jordan', false);
		expect(await moveYouthPost(db, p.id, 'ready', 'Pat', true)).toMatchObject({
			ok: false,
			problem: 'checklist'
		});
		await tickAll(p.id);
		expect(await moveYouthPost(db, p.id, 'ready', 'Pat', true)).toMatchObject({
			ok: false,
			problem: 'people'
		});
		await setPeopleChecked(db, p.id, true, 'Pat');
		expect(await moveYouthPost(db, p.id, 'ready', 'Pat', true)).toMatchObject({ ok: true });
		expect((await getPost(db, p.id))!).toMatchObject({ state: 'ready', approvedBy: 'Pat' });
	});

	it('refuses Ready while a picture is not cleared, with the same words as Main', async () => {
		const m = await picture({ releaseOnFile: false });
		const p = await readyToApprove();
		const card = (await getPost(db, p.id))!;
		await savePost(db, p.id, { ...card, media: [m.id] }, 'Jordan', card.updatedAt, NOW);
		await setPeopleChecked(db, p.id, true, 'Pat');
		const r = await moveYouthPost(db, p.id, 'ready', 'Pat', true);
		expect(r).toMatchObject({ ok: false, problem: 'not-safe' });
		expect(!r.ok && r.safety).toEqual([
			{ id: m.id, reason: 'release', words: 'has no photo release ticked yet.' }
		]);
	});

	it('holds a picture with an under-18 in it until their social consent, and says nobody', async () => {
		const m = await picture();
		await markMinor(db, 'Jordan', '2027-03', 'Pat', NOW);
		await linkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		const p = await readyToApprove();
		const card = (await getPost(db, p.id))!;
		await savePost(db, p.id, { ...card, media: [m.id] }, 'Jordan', card.updatedAt, NOW);
		await setPeopleChecked(db, p.id, true, 'Pat');
		const r = await moveYouthPost(db, p.id, 'ready', 'Pat', true);
		expect(r).toMatchObject({ ok: false, problem: 'not-safe' });
		expect(JSON.stringify(r)).not.toContain('Jordan');
		const words = { team: '', website: 'yes', social: 'yes', sharing: '' };
		await saveConsent(db, 'Jordan', words, 'Pat', NOW);
		expect(await moveYouthPost(db, p.id, 'ready', 'Pat', true)).toMatchObject({ ok: true });
	});

	it('reports each part in youthSafety', async () => {
		const p = await youthIdea();
		expect(await youthSafety(db, p)).toEqual({
			media: [],
			checklistDone: false,
			peopleChecked: false,
			listEnded: 0,
			ok: false
		});
		await tickAll(p.id);
		await setPeopleChecked(db, p.id, true, 'Pat');
		expect(await youthSafety(db, (await getPost(db, p.id))!)).toMatchObject({ ok: true });
	});

	it('clears the people check and drops Ready when the pictures change (Posted never moves)', async () => {
		const m = await picture();
		const p = await readyToApprove();
		await moveYouthPost(db, p.id, 'ready', 'Pat', true);
		const card = (await getPost(db, p.id))!;
		const saved = await savePost(
			db,
			p.id,
			{ ...card, media: [m.id] },
			'Jordan',
			card.updatedAt,
			NOW
		);
		expect(saved.ok && saved.post).toMatchObject({
			state: 'making',
			peopleCheckedAt: null,
			approvedAt: null
		});
		// Saving the same pictures again leaves the people check alone.
		await setPeopleChecked(db, p.id, true, 'Pat');
		const again = (await getPost(db, p.id))!;
		const same = await savePost(
			db,
			p.id,
			{ ...again, caption: 'New words' },
			'Jordan',
			again.updatedAt,
			NOW
		);
		expect(same.ok && same.post.peopleCheckedAt).not.toBeNull();
		// A posted card keeps its state and its record.
		await moveYouthPost(db, p.id, 'ready', 'Pat', true);
		await moveYouthPost(db, p.id, 'posted', 'Pat', true);
		const posted = (await getPost(db, p.id))!;
		const m2 = await picture();
		const after = await savePost(
			db,
			p.id,
			{ ...posted, media: [m.id, m2.id] },
			'Jordan',
			posted.updatedAt,
			NOW
		);
		expect(after.ok && after.post.state).toBe('posted');
	});

	it('checks the checklist and people again at Posted', async () => {
		const p = await readyToApprove();
		await moveYouthPost(db, p.id, 'ready', 'Pat', true);
		await setPeopleChecked(db, p.id, false, 'Pat');
		expect(await moveYouthPost(db, p.id, 'posted', 'Pat', true)).toMatchObject({
			ok: false,
			problem: 'people'
		});
	});
});

describe('the youth writes', () => {
	beforeEach(switchOn);

	it('asks for a check on a Being made card only, and needs-a-change sends it back with a note', async () => {
		const p = await youthIdea();
		expect(await askForCheck(db, p.id, 'Jordan')).toMatchObject({
			ok: false,
			problem: 'not-making'
		});
		await moveYouthPost(db, p.id, 'making', 'Jordan', false);
		expect(await askForCheck(db, p.id, 'Jordan')).toMatchObject({
			ok: true,
			post: { checkAskedBy: 'Jordan' }
		});
		expect(await needsChange(db, p.id, '', 'Pat')).toMatchObject({ ok: false, problem: 'note' });
		expect(await needsChange(db, p.id, 'x'.repeat(201), 'Pat')).toMatchObject({ ok: false });
		const r = await needsChange(db, p.id, 'Crop  the\nsign out', 'Pat');
		expect(r).toMatchObject({
			ok: true,
			post: {
				state: 'making',
				changeNote: 'Crop the sign out',
				checkAskedAt: null,
				approvedAt: null
			}
		});
		// Asking again clears the note.
		expect(await askForCheck(db, p.id, 'Jordan')).toMatchObject({
			ok: true,
			post: { changeNote: '' }
		});
		// A card that is not waiting cannot be sent back.
		const q = await youthIdea('Another');
		expect(await needsChange(db, q.id, 'Fix it', 'Pat')).toMatchObject({
			ok: false,
			problem: 'not-waiting'
		});
	});

	it('sends a Ready card back with the note and clears the approval', async () => {
		const p = await readyToApprove();
		await moveYouthPost(db, p.id, 'ready', 'Pat', true);
		expect(await needsChange(db, p.id, 'Wrong music', 'Pat')).toMatchObject({
			ok: true,
			post: { state: 'making', approvedAt: null, changeNote: 'Wrong music' }
		});
	});

	it('takes down a Posted card only, once, and never deletes', async () => {
		const p = await readyToApprove();
		expect(await takeDown(db, p.id, 'mistake', 'Pat')).toMatchObject({
			ok: false,
			problem: 'not-posted'
		});
		await moveYouthPost(db, p.id, 'ready', 'Pat', true);
		await moveYouthPost(db, p.id, 'posted', 'Pat', true);
		expect(await takeDown(db, p.id, 'nonsense', 'Pat')).toMatchObject({
			ok: false,
			problem: 'reason'
		});
		expect(await takeDown(db, p.id, 'mistake', 'Pat')).toMatchObject({ ok: true });
		expect(await takeDown(db, p.id, 'mistake', 'Pat')).toMatchObject({
			ok: false,
			problem: 'stale'
		});
		expect((await getPost(db, p.id))!.state).toBe('posted');
	});

	it('refuses every youth write on a Main card', async () => {
		const m = await addPost(db, WEEK, { title: 'Main card', format: 'quote' }, 'Sam', NOW);
		if (!m.ok) throw new Error('add');
		const id = m.post.id;
		expect(await askForCheck(db, id, 'Sam')).toMatchObject({ ok: false });
		expect(await needsChange(db, id, 'x', 'Pat')).toMatchObject({ ok: false });
		expect(await setPeopleChecked(db, id, true, 'Pat')).toMatchObject({ ok: false });
		expect(await takeDown(db, id, 'mistake', 'Pat')).toMatchObject({ ok: false });
		expect(await moveYouthPost(db, id, 'making', 'Sam', true)).toMatchObject({ ok: false });
		expect((await getPost(db, id))!.state).toBe('idea');
	});

	it('carries a youth card to next week on the same account', async () => {
		const { carryPost } = await import('./social');
		const p = await youthIdea();
		const r = await carryPost(db, p.id, 'Pat', NOW);
		expect(r.ok && r.post).toMatchObject({ week: '2026-12-07', account: 'youth' });
		expect(await listWeek(db, '2026-12-07', 'youth')).toHaveLength(1);
		expect(await listWeek(db, '2026-12-07')).toHaveLength(0);
	});

	it('copied the old rows across as Main when the migration ran', async () => {
		// A card added the old way (no account given) is Main, and Main reads exactly as before.
		const m = await addPost(
			db,
			WEEK,
			{ title: 'Old style', format: 'quote', platform: 'facebook' },
			'Sam',
			NOW
		);
		expect(m.ok && m.post).toMatchObject({ account: 'main', platform: 'facebook', changeNote: '' });
	});
});
