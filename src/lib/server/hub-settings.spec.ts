// Hub settings over the real migrations: defaults when nothing is saved, merge, validation,
// save publishes at once with its note and revision, restore, and who may open the screen.
// Placeholder links only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import {
	HUB_SETTINGS_DEFAULTS,
	SETTINGS_KIND,
	SETTINGS_SLUG,
	mergeHubSettings,
	parseLeads,
	validateHubSettings
} from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getBySlug, listRevisions } from './documents';
import {
	getHubSettings,
	requireYouthOn,
	restoreHubSettings,
	saveHubSettings,
	youthAccountOn
} from './hub-settings';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
// Links and checks is the `?show=links` part of Switches (step 11 part 5); the old address keeps the
// actions and forwards the load (switches-route.spec.ts tests the forward).
const route = await import('../../routes/(admin)/admin/switches/+page.server.js');
const screen = { load: route.load, actions: route.actions };

const mine = {
	liveEmbedUrl: 'https://example.com/live',
	checked: {
		desk: true,
		slides: false,
		stream: false,
		order: true,
		'panel-atem-sdi-pro-iso': false
	},
	youthAccount: false,
	teamFocus: false,
	coverCascade: false,
	bandRota: false,
	teamChat: false,
	chatMinors: false,
	gifSearch: false,
	chatDirect: false,
	chatVoice: false,
	chatHubRooms: false,
	chatAi: false,
	chatAiDailyCents: 25,
	chatAiPersonLimit: 8,
	voiceMinutesCap: 20000,
	coverCascadeHours: 24,
	orderLateHour: 18,
	subsplashFeed: false,
	creativeLeads: ['Sam', 'Pat'],
	worshipLeads: ['Sam'],
	leaderPhotos: { Sam: 'media:sam-face' } as Record<string, string>
};

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/switches?show=links');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });

beforeEach(() => {
	env.DB = memoryD1();
});

describe('mergeHubSettings', () => {
	it('is the defaults for nothing, junk or an empty object', () => {
		for (const m of [undefined, null, 'x', [], {}])
			expect(mergeHubSettings(m)).toEqual(HUB_SETTINGS_DEFAULTS);
	});
	it('keeps what is valid and falls back field by field', () => {
		const s = mergeHubSettings({
			liveEmbedUrl: ' https://example.com/live ',
			checked: { desk: true, slides: 'yes' }
		});
		expect(s.liveEmbedUrl).toBe('https://example.com/live');
		expect(s.checked).toEqual({ ...HUB_SETTINGS_DEFAULTS.checked, desk: true });
	});
});

describe('a stored copy with the old form links', () => {
	it('loads, and drops them', () => {
		const s = mergeHubSettings({
			...mine,
			joinFormUrl: 'https://example.com/join',
			trainingFormUrl: 'https://example.com/training',
			problemFormUrl: 'https://example.com/problem'
		});
		expect(s).toEqual(mine);
	});
});

describe('validateHubSettings', () => {
	it('accepts good settings', () => {
		expect(validateHubSettings(mine)).toEqual({ ok: true, settings: mine });
	});
	it('puts a problem beside each bad link', () => {
		const r = validateHubSettings({
			...mine,
			liveEmbedUrl: 'javascript:alert(1)'
		});
		expect(r.ok).toBe(false);
		if (!r.ok) expect(r.problems.map((p) => p.field)).toEqual(['liveEmbedUrl']);
	});
	it('refuses spaces and non-web links', () => {
		for (const bad of ['/relative', 'ftp://example.com', 'https://exa mple.com', 'example.com'])
			expect(validateHubSettings({ ...mine, liveEmbedUrl: bad }).ok).toBe(false);
	});
	it('wants a yes or no for every mark', () => {
		expect(validateHubSettings({ ...mine, checked: { desk: true } }).ok).toBe(false);
	});
	it('wants a yes or no for the youth account, and it defaults to off', () => {
		expect(HUB_SETTINGS_DEFAULTS.youthAccount).toBe(false);
		expect(mergeHubSettings({ youthAccount: 'yes' }).youthAccount).toBe(false);
		expect(mergeHubSettings({ youthAccount: true }).youthAccount).toBe(true);
		expect(mergeHubSettings({}).teamFocus).toBe(false);
		expect(mergeHubSettings({ teamFocus: true }).teamFocus).toBe(true);
		const r = validateHubSettings({ ...mine, youthAccount: 'yes' });
		expect(r.ok).toBe(false);
		expect(!r.ok && r.problems.map((p) => p.field)).toEqual(['youthAccount']);
		expect(validateHubSettings({ ...mine, youthAccount: true }).ok).toBe(true);
	});
	it('keeps Ask in turn off by default, with whole hours from 1 to 48', () => {
		expect(HUB_SETTINGS_DEFAULTS.coverCascade).toBe(false);
		expect(HUB_SETTINGS_DEFAULTS.coverCascadeHours).toBe(24);
		expect(mergeHubSettings({ coverCascade: 'yes' }).coverCascade).toBe(false);
		expect(mergeHubSettings({ coverCascade: true, coverCascadeHours: 12 })).toMatchObject({
			coverCascade: true,
			coverCascadeHours: 12
		});
		expect(mergeHubSettings({ coverCascadeHours: 0 }).coverCascadeHours).toBe(24);
		for (const bad of [0, 49, 2.5, '12'])
			expect(validateHubSettings({ ...mine, coverCascadeHours: bad }).ok).toBe(false);
		expect(validateHubSettings({ ...mine, coverCascade: true, coverCascadeHours: 6 }).ok).toBe(
			true
		);
	});
	it('keeps the Subsplash feed off by default and takes only yes or no', () => {
		expect(HUB_SETTINGS_DEFAULTS.subsplashFeed).toBe(false);
		expect(mergeHubSettings({ subsplashFeed: 'yes' }).subsplashFeed).toBe(false);
		expect(mergeHubSettings({ subsplashFeed: true }).subsplashFeed).toBe(true);
		expect(validateHubSettings({ ...mine, subsplashFeed: 'on' }).ok).toBe(false);
		expect(validateHubSettings({ ...mine, subsplashFeed: true }).ok).toBe(true);
	});
	it('names the worship leaders by first name, Leslie until saved', () => {
		expect(HUB_SETTINGS_DEFAULTS.worshipLeads).toEqual(['Leslie']);
		expect(mergeHubSettings({ worshipLeads: [' Sam '] }).worshipLeads).toEqual(['Sam']);
		for (const bad of [[], 'Sam', ['sam@example.com']])
			expect(mergeHubSettings({ worshipLeads: bad }).worshipLeads).toEqual(['Leslie']);
		const r = validateHubSettings({ ...mine, worshipLeads: ['555 0100'] });
		expect(!r.ok && r.problems.map((p) => p.field)).toEqual(['worshipLeads']);
	});
	it('names the Creative leads by first name, Jess and Nathan until saved', () => {
		expect(HUB_SETTINGS_DEFAULTS.creativeLeads).toEqual(['Jess', 'Nathan']);
		expect(mergeHubSettings({ creativeLeads: [' Sam ', 'Pat'] }).creativeLeads).toEqual([
			'Sam',
			'Pat'
		]);
		for (const bad of [[], 'Sam', ['Sam', 3], ['sam@example.com'], ['A', 'B', 'C', 'D', 'E']])
			expect(mergeHubSettings({ creativeLeads: bad }).creativeLeads).toEqual(['Jess', 'Nathan']);
		const r = validateHubSettings({ ...mine, creativeLeads: ['555 0100'] });
		expect(!r.ok && r.problems.map((p) => p.field)).toEqual(['creativeLeads']);
		expect(parseLeads('Sam, Pat')).toEqual(['Sam', 'Pat']);
		expect(parseLeads('Sam and Mary-Jo')).toEqual(['Sam', 'Mary-Jo']);
		expect(parseLeads('Sam, https://x.example')).toEqual([]);
		expect(parseLeads('')).toEqual([]);
	});
	it('keeps leader photos as first name to a library picture, the four headshots by default', () => {
		expect(HUB_SETTINGS_DEFAULTS.leaderPhotos.Jess).toBe('media:leader-jess');
		expect(
			mergeHubSettings({
				leaderPhotos: { Sam: 'media:sam-face', Pat: 'https://x.example/p.jpg', '5': 'media:x' }
			}).leaderPhotos
		).toEqual({ Sam: 'media:sam-face' });
		expect(mergeHubSettings({ leaderPhotos: 'media:x' }).leaderPhotos).toEqual(
			HUB_SETTINGS_DEFAULTS.leaderPhotos
		);
		const r = validateHubSettings({ ...mine, leaderPhotos: { Sam: '/photos/sam.jpg' } });
		expect(!r.ok && r.problems.map((p) => p.field)).toEqual(['leaderPhotos']);
		expect(validateHubSettings({ ...mine, leaderPhotos: {} }).ok).toBe(true);
	});
});

describe('getHubSettings and saveHubSettings', () => {
	it('gives the defaults when nothing is saved', async () => {
		expect(await getHubSettings(env.DB)).toEqual(HUB_SETTINGS_DEFAULTS);
	});
	it('gives the defaults when the read fails', async () => {
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await getHubSettings(broken)).toEqual(HUB_SETTINGS_DEFAULTS);
	});
	it('creates the document and publishes at once, with the note and a revision', async () => {
		const r = await saveHubSettings(env.DB, mine, 'Marked the desk checked', 'Pat');
		expect(r.ok).toBe(true);
		expect(await getHubSettings(env.DB)).toEqual(mine);
		const doc = (await getBySlug(env.DB, SETTINGS_KIND, SETTINGS_SLUG))!;
		expect(doc.status).toBe('published');
		expect(doc.hasChanges).toBe(false);
		const revs = await listRevisions(env.DB, doc.id);
		expect(revs.map((x) => x.action)).toEqual(['publish', 'save', 'create']);
		expect(revs[0]).toMatchObject({ note: 'Marked the desk checked', editedBy: 'Pat' });
	});
	it('a second save replaces the live settings and keeps the history', async () => {
		await saveHubSettings(env.DB, mine, 'First', 'Pat');
		const next = { ...mine, checked: { ...mine.checked, slides: true } };
		await saveHubSettings(env.DB, next, 'Slides checked', 'Pat');
		expect((await getHubSettings(env.DB)).checked.slides).toBe(true);
		const doc = (await getBySlug(env.DB, SETTINGS_KIND, SETTINGS_SLUG))!;
		expect((await listRevisions(env.DB, doc.id)).length).toBe(5);
	});
	it('reads the youth switch (never throws, off on a failure) and 404s when it is off', async () => {
		expect(await youthAccountOn(env.DB)).toBe(false);
		await expect(requireYouthOn(env.DB)).rejects.toMatchObject({ status: 404 });
		await saveHubSettings(env.DB, { ...mine, youthAccount: true }, 'Leadership said yes', 'Pat');
		expect(await youthAccountOn(env.DB)).toBe(true);
		await expect(requireYouthOn(env.DB)).resolves.toBeUndefined();
		const broken = {
			prepare: () => {
				throw new Error('down');
			}
		} as unknown as D1Database;
		expect(await youthAccountOn(broken)).toBe(false);
	});
	it('refuses a save from a stale screen', async () => {
		await saveHubSettings(env.DB, mine, 'First', 'Pat');
		const r = await saveHubSettings(env.DB, mine, 'Second', 'Pat', '2000-01-01T00:00:00.000Z');
		expect(r).toMatchObject({ ok: false, problem: 'conflict' });
	});
});

describe('restoreHubSettings', () => {
	it('brings an old version back and makes it live at once', async () => {
		await saveHubSettings(env.DB, mine, 'First', 'Pat');
		await saveHubSettings(
			env.DB,
			{ ...mine, liveEmbedUrl: 'https://example.com/other' },
			'Changed link',
			'Pat'
		);
		const doc = (await getBySlug(env.DB, SETTINGS_KIND, SETTINGS_SLUG))!;
		const first = (await listRevisions(env.DB, doc.id)).find(
			(r) => r.action === 'publish' && r.note === 'First'
		)!;
		const r = await restoreHubSettings(env.DB, Number(first.id), 'Jordan');
		expect(r.ok).toBe(true);
		expect((await getHubSettings(env.DB)).liveEmbedUrl).toBe('https://example.com/live');
		const after = (await getBySlug(env.DB, SETTINGS_KIND, SETTINGS_SLUG))!;
		expect(after.hasChanges).toBe(false);
	});
	it('says so when nothing was ever saved', async () => {
		expect(await restoreHubSettings(env.DB, 1, 'Pat')).toMatchObject({
			ok: false,
			problem: 'not-found'
		});
	});
});

describe('Links and checks (/admin/switches?show=links)', () => {
	const set = (key: string, value: string) => form({ key, value });

	it('is closed to a volunteer, load and actions alike', async () => {
		for (const fn of [screen.load, screen.actions.set, screen.actions.restore]) {
			try {
				await call(fn, { locals: locals(['volunteer']), request: set('checked.desk', '1') });
				expect.unreachable();
			} catch (e) {
				expect(isHttpError(e) && e.status).toBe(403);
			}
		}
		expect(await getBySlug(env.DB, SETTINGS_KIND, SETTINGS_SLUG)).toBeNull();
	});
	it('opens on the defaults for an editor', async () => {
		const d = await call(screen.load, { locals: locals(['volunteer', 'editor']) });
		expect(d.settings).toEqual(HUB_SETTINGS_DEFAULTS);
		expect(d.doc).toBeNull();
	});
	it('saves one setting at a time, live at once, with the old value for Undo', async () => {
		const ed = locals(['volunteer', 'editor']);
		const r = await call(screen.actions.set, {
			locals: ed,
			request: set('liveEmbedUrl', 'https://example.com/live')
		});
		expect(r).toMatchObject({
			key: 'liveEmbedUrl',
			before: HUB_SETTINGS_DEFAULTS.liveEmbedUrl
		});
		await call(screen.actions.set, { locals: ed, request: set('checked.desk', '1') });
		await call(screen.actions.set, { locals: ed, request: set('creativeLeads', 'Sam,  Pat') });
		const now = await getHubSettings(env.DB);
		expect(now).toMatchObject({
			liveEmbedUrl: 'https://example.com/live',
			creativeLeads: ['Sam', 'Pat']
		});
		expect(now.checked.desk).toBe(true);
		// The same value again changes nothing and writes no revision.
		const d1 = await call(screen.load, { locals: ed });
		const again = await call(screen.actions.set, { locals: ed, request: set('checked.desk', '1') });
		expect(again.unchanged).toBe(true);
		const d = await call(screen.load, { locals: ed });
		expect(d.revisions.length).toBe(d1.revisions.length);
		expect(d.revisions[0].note).toBe('Changed Creative team leads');
		// Undo is the old value posted back the same way.
		const undo = await call(screen.actions.set, { locals: ed, request: set('checked.desk', '0') });
		expect(undo.before).toBe('1');
		expect((await getHubSettings(env.DB)).checked.desk).toBe(false);
	});
	it('leaves the leaders switches to leaders and admins', async () => {
		const ed = locals(['volunteer', 'editor']);
		const r = await call(screen.actions.set, { locals: ed, request: set('youthAccount', '1') });
		expect(r.status).toBe(403);
		expect(await youthAccountOn(env.DB)).toBe(false);
		const leader = locals(['volunteer', 'coordinator']);
		await call(screen.actions.set, { locals: leader, request: set('youthAccount', '1') });
		await call(screen.actions.set, { locals: leader, request: set('teamFocus', '1') });
		expect(await getHubSettings(env.DB)).toMatchObject({ youthAccount: true, teamFocus: true });
		const d = await call(screen.load, { locals: ed });
		expect(d.canSafeguard).toBe(false);
		// An editor can still change their own settings without touching the leaders' ones.
		await call(screen.actions.set, { locals: ed, request: set('checked.order', '1') });
		expect(await getHubSettings(env.DB)).toMatchObject({ youthAccount: true, teamFocus: true });
		// Nor can an editor bring back a version with the switches set differently.
		await call(screen.actions.set, { locals: leader, request: set('youthAccount', '0') });
		const on = d.revisions.find((x: { note: string }) => x.note === 'Changed Team focus');
		const back = await call(screen.actions.restore, {
			locals: ed,
			request: form({ revision: String(on.id) })
		});
		expect(back.status).toBe(400);
		expect(await youthAccountOn(env.DB)).toBe(false);
	});
	it('refuses a key not on the list and a bad value, and writes nothing', async () => {
		const ed = locals(['coordinator']);
		const odd = await call(screen.actions.set, { locals: ed, request: set('note', 'x') });
		expect(odd.status).toBe(400);
		const bad = await call(screen.actions.set, {
			locals: ed,
			request: set('liveEmbedUrl', 'not a link')
		});
		expect(bad.status).toBe(400);
		expect(bad.data.key).toBe('liveEmbedUrl');
		expect(await getBySlug(env.DB, SETTINGS_KIND, SETTINGS_SLUG)).toBeNull();
	});
	it('restores an older version, live at once', async () => {
		const ed = locals(['coordinator']);
		await call(screen.actions.set, {
			locals: ed,
			request: set('liveEmbedUrl', 'https://example.com/live')
		});
		await call(screen.actions.set, {
			locals: ed,
			request: set('liveEmbedUrl', 'https://example.com/changed')
		});
		const d = await call(screen.load, { locals: ed });
		// Each change is a save and a publish; the older publish is the first link.
		const old = d.revisions.filter((x: { action: string }) => x.action === 'publish')[1];
		const r = await call(screen.actions.restore, {
			locals: ed,
			request: form({ revision: String(old.id) })
		});
		expect(r.restored).toBe(true);
		expect((await getHubSettings(env.DB)).liveEmbedUrl).toBe('https://example.com/live');
	});
});
