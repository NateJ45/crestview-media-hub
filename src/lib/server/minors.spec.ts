// Under-18 records and what they enforce, over the real migrations (node:sqlite) and the
// fixture rota (placeholder names, invented guardian details). A fixed clock throughout.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { adminQueue } from '#lib/admin-queue.js';
import type { Snapshot } from '#lib/rota-types.js';
import { fakeWebp } from './avatar.testutil';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { createMedia, getMedia, isPublicReady, listMedia, saveMedia } from './media';
import {
	adultAgreed,
	getMinor,
	linkPerson,
	markMinor,
	maybeSweepAdults,
	mediaHolds,
	minorsNow,
	ownMinorView,
	removeMark,
	saveConsent,
	saveGuardian,
	supervisionFor,
	sweepAdults,
	unlinkPerson,
	withoutGuardian
} from './minors';
import { forYou } from './for-you';
import { setPlan } from './newcomer';
import {
	getProfile,
	loadDirectory,
	loadFaces,
	savePhoto,
	saveSharing,
	visiblePhoto
} from './profiles';
import { buildSearchIndex } from './search-sources';

const env: {
	DB: ReturnType<typeof memoryD1>;
	PUBLIC_ORIGIN: string;
	MEDIA: R2Bucket;
} = { DB: null as never, PUBLIC_ORIGIN: 'https://hub.example', MEDIA: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const personPage = await import('../../routes/(admin)/admin/people/[name]/+page.server.js');
// The Under 18s list is a part of the Safeguarding page now (step 11); /admin/people/safeguarding?view=under-18 forwards.
const safeguardingPage =
	await import('../../routes/(admin)/admin/people/safeguarding/+page.server.js');
const listPage = {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	load: async (ev: any) => ((await safeguardingPage.load(ev)) as { under18: unknown }).under18
};
const mediaPage = await import('../../routes/(admin)/admin/media/[id]/+page.server.js');
const { scheduleDesk } = await import('./schedule-desk.js');
const teamPage = await import('../../routes/(team)/my/team/people/+page.server.js');
const detailsPage = await import('../../routes/(team)/my/details/+page.server.js');

const NOW = new Date('2026-11-29T12:00:00Z');
const TODAY = '2026-11-29';
/** Invented; none of it may ever reach a volunteer. */
const GUARDIAN = {
	name: 'Placeholder Guardian',
	relationship: 'Aunt-placeholder',
	phone: '555 010 7777',
	email: 'guardian@example.org',
	copy: true
};
const SECRETS = [GUARDIAN.name, GUARDIAN.relationship, GUARDIAN.phone, GUARDIAN.email];
const leaks = (v: unknown) => SECRETS.filter((s) => JSON.stringify(v).includes(s));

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

let db: ReturnType<typeof memoryD1>;
beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	db = env.DB = memoryD1();
	env.MEDIA = memoryR2();
	await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
});
afterEach(() => vi.useRealTimers());

const mark = (person = 'Jordan', turns18 = '2027-03') => markMinor(db, person, turns18, 'Pat', NOW);
const consent = (o: Partial<Record<'team' | 'website' | 'social' | 'sharing', string>>) =>
	saveConsent(db, 'Jordan', { team: '', website: '', social: '', sharing: '', ...o }, 'Pat', NOW);

const rows = async (sql: string) => (await db.prepare(sql).all<Record<string, unknown>>()).results;

describe('marking and the guardian record', () => {
	it('stores only a month, switches contact sharing off, and records who and when', async () => {
		await saveSharing(db, 'Jordan', { showEmail: true, showPhone: true, phone: '555 010 0000' });
		expect(await mark()).toMatchObject({ ok: true });
		const [row] = await rows(`SELECT * FROM minors`);
		expect(row).toMatchObject({ person: 'Jordan', turns18: '2027-03', created_by: 'Pat' });
		expect(Object.keys(row).join()).not.toMatch(/birth|dob/i);
		expect(await getProfile(db, 'Jordan')).toMatchObject({ showEmail: false, showPhone: false });
	});

	it('refuses a name not on the Roster, a past month and two names that differ only by case', async () => {
		expect((await markMinor(db, 'Nobody', '2027-03', 'Pat', NOW)).ok).toBe(false);
		expect((await mark('Jordan', '2026-10')).ok).toBe(false);
		await db
			.prepare(`INSERT INTO people (rota, sort, status) VALUES ('JORDAN', 99, 'On rota')`)
			.run();
		expect((await mark()).ok).toBe(false);
	});

	it('wants a name and a way to reach the guardian, and keeps them out of the audit', async () => {
		await mark();
		expect(await withoutGuardian(db, TODAY)).toEqual(['Jordan']);
		const half = { ...GUARDIAN, phone: '', email: '' };
		expect((await saveGuardian(db, 'Jordan', half, 'Pat', NOW)).ok).toBe(false);
		expect((await saveGuardian(db, 'Jordan', GUARDIAN, 'Pat', NOW)).ok).toBe(true);
		expect(await withoutGuardian(db, TODAY)).toEqual([]);
		expect((await getMinor(db, 'jordan', TODAY))?.guardian).toMatchObject({
			name: GUARDIAN.name,
			copy: true,
			by: 'Pat'
		});
		await consent({ website: 'yes' });
		expect(leaks(await rows(`SELECT * FROM audit`))).toEqual([]);
		// Summaries carry a yes or no, never the details.
		expect(leaks([...(await minorsNow(db, TODAY)).values()])).toEqual([]);
		expect(leaks(await ownMinorView(db, 'Jordan', TODAY))).toEqual([]);
	});

	it('stamps each consent only when it changes', async () => {
		await mark();
		await consent({ website: 'yes' });
		vi.setSystemTime(new Date('2026-12-05T12:00:00Z'));
		await saveConsent(
			db,
			'Jordan',
			{ team: 'yes', website: 'yes', social: 'no', sharing: '' },
			'Sam',
			new Date()
		);
		const m = (await getMinor(db, 'Jordan', '2026-12-05'))!;
		expect(m.consent.website).toMatchObject({ value: true, by: 'Pat' });
		expect(m.consent.team).toMatchObject({ value: true, by: 'Sam' });
		expect(m.consent.social).toMatchObject({ value: false, by: 'Sam' });
		expect(m.sharing).toEqual({ value: null, by: '', at: null });
	});
});

describe('turning 18', () => {
	beforeEach(async () => {
		await mark();
		await saveGuardian(db, 'Jordan', GUARDIAN, 'Pat', NOW);
	});

	it('stays through the month itself', async () => {
		vi.setSystemTime(new Date('2027-03-31T20:00:00Z'));
		expect(await sweepAdults(db, new Date())).toBe(0);
		expect((await minorsNow(db, '2027-03-31')).has('jordan')).toBe(true);
	});

	it('clears the month after, even before the sweep, and archives the guardian with an audit row', async () => {
		vi.setSystemTime(new Date('2027-04-01T12:00:00Z'));
		// Every read already treats them as an adult.
		expect((await minorsNow(db, '2027-04-01')).size).toBe(0);
		expect(await getMinor(db, 'Jordan', '2027-04-01')).toBeNull();
		await maybeSweepAdults(db);
		const [row] = await rows(`SELECT * FROM minors`);
		expect(row).toMatchObject({
			ended_reason: 'turned18',
			ended_by: 'Hub',
			guardian_name: GUARDIAN.name
		});
		const audit = await rows(`SELECT * FROM audit WHERE action = 'minor.turned18'`);
		expect(audit).toHaveLength(1);
		expect(await sweepAdults(db, new Date())).toBe(0);
	});
});

describe('contact sharing is locked', () => {
	const jordan = async () =>
		(await loadDirectory(db, { person: 'Sam', moderate: false }, TODAY)).find(
			(p) => p.rota === 'Jordan'
		)!;

	it('cannot be switched on, and is never shown even if the row says on', async () => {
		await mark();
		await saveSharing(db, 'Jordan', { showEmail: true, showPhone: true, phone: '555 010 0000' });
		expect(await getProfile(db, 'Jordan')).toMatchObject({ showEmail: false, showPhone: false });
		await db.prepare(`UPDATE profiles SET show_email = 1, show_phone = 1`).run();
		expect(await jordan()).toMatchObject({ email: '', phone: '' });
		// Name and bio still show, as the owner decided.
		expect((await jordan()).name).toBe('Jordan Example');
	});

	it('opens with a recorded agreement, and shuts again when it is taken back', async () => {
		await mark();
		await consent({ sharing: 'yes' });
		await saveSharing(db, 'Jordan', { showEmail: true, showPhone: true, phone: '555 010 0000' });
		expect((await jordan()).phone).toBe('555 010 0000');
		await consent({ sharing: 'no' });
		expect(await jordan()).toMatchObject({ email: '', phone: '' });
		expect(await getProfile(db, 'Jordan')).toMatchObject({ showEmail: false, showPhone: false });
	});

	it('the directory does not say who is under 18', async () => {
		const before = Object.keys(await jordan()).sort();
		await mark();
		const after = await jordan();
		expect(Object.keys(after).sort()).toEqual(before);
		expect(JSON.stringify(after)).not.toMatch(/under|minor|turns|guardian|consent/i);
	});

	it('draws no team photo where team area is not agreed', async () => {
		const saved = await savePhoto(db, env.MEDIA, 'Jordan', {
			big: { mime: 'image/webp', bytes: fakeWebp(256) },
			small: { mime: 'image/webp', bytes: fakeWebp(96) }
		});
		const id = saved.ok ? saved.id : '';
		await mark();
		expect((await loadFaces(db, TODAY)).jordan).toMatchObject({ kind: 'photo' });
		await consent({ team: 'no' });
		expect((await loadFaces(db, TODAY)).jordan).toBeUndefined();
		expect(await visiblePhoto(db, id, TODAY)).toBeNull();
	});
});

/** A tiny PNG header: enough for the type and size checks. */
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
			fields: {
				alt: 'A placeholder picture',
				releaseOnFile: true,
				releaseBy: 'Pat',
				...fields
			}
		},
		'Pat',
		NOW
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
};
const ready = async (id: string) => isPublicReady((await getMedia(db, id))!);

describe('pictures', () => {
	it('holds a picture with an under-18 in it until website consent, release rule unchanged', async () => {
		const m = await picture();
		await mark();
		expect(await ready(m.id)).toBe(true); // not linked: the hub cannot know
		await linkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		expect(await ready(m.id)).toBe(false);
		expect(await listMedia(db, { filter: 'ready' })).toEqual([]);
		expect((await mediaHolds(db, [(await getMedia(db, m.id))!])).get(m.id)).toEqual([
			{ person: 'Jordan', why: 'consent' }
		]);
		await consent({ team: 'yes', social: 'yes' });
		expect(await ready(m.id)).toBe(false); // only the website scope counts
		await consent({ website: 'yes' });
		expect(await ready(m.id)).toBe(true);
		// Consent never stands in for the release.
		await saveMedia(db, m.id, { releaseOnFile: false }, 'Pat');
		expect(await ready(m.id)).toBe(false);
	});

	it('is released by taking the person off', async () => {
		const m = await picture();
		await mark();
		await linkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		await unlinkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		expect(await ready(m.id)).toBe(true);
	});

	it('keeps a childhood picture held after 18 until they agree themselves', async () => {
		const m = await picture();
		await mark();
		await linkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		expect((await adultAgreed(db, m.id, 'Jordan', 'Pat', NOW)).ok).toBe(false);
		vi.setSystemTime(new Date('2027-05-01T12:00:00Z'));
		await sweepAdults(db, new Date());
		expect(await ready(m.id)).toBe(false);
		expect((await adultAgreed(db, m.id, 'Jordan', 'Pat', new Date())).ok).toBe(true);
		expect(await ready(m.id)).toBe(true);
	});

	it('does not hold for a marker made by mistake', async () => {
		const m = await picture();
		await mark();
		await linkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		await removeMark(db, 'Jordan', 'Pat', NOW);
		expect(await ready(m.id)).toBe(true);
	});

	it('never lets the words name an under-18', async () => {
		const m = await picture();
		await mark();
		const named = await saveMedia(db, m.id, { caption: 'Jordan at the desk' }, 'Pat');
		expect(named).toEqual({ ok: false, problem: 'names-minor' });
		await expect(picture({ alt: 'Jordan smiling' })).rejects.toThrow('names-minor');
		// A name already there when the person is linked keeps it off public pages.
		const old = await picture({ caption: 'Sam at the desk' });
		await mark('Sam');
		await linkPerson(db, old.id, 'Sam', 'Pat', NOW);
		await saveConsentFor('Sam', 'yes');
		expect(await ready(old.id)).toBe(false);
	});
});

const saveConsentFor = (person: string, website: string) =>
	saveConsent(db, person, { team: '', website, social: '', sharing: '' }, 'Pat', NOW);

describe('supervision from the rota and the buddy plans', () => {
	it('flags a pairing a leader sets', async () => {
		await mark();
		const date = (fixture as unknown as Snapshot).services.find((s) => s.date > TODAY)!.date;
		const set = await setPlan(
			db,
			{ person: 'Jordan', date, job: 'sound', buddy: 'Pat' },
			'Pat',
			TODAY
		);
		expect(set.ok).toBe(true);
		const flags = await supervisionFor(db, TODAY);
		expect(flags.some((f) => f.kind === 'pair' && f.people.includes('Jordan'))).toBe(true);
	});

	it('has nothing to say with nobody under 18', async () => {
		expect(await supervisionFor(db, TODAY)).toEqual([]);
	});
});

// ---------- who can see what ----------

const locals = (roles: AnyRole[], rota: string | null = 'Sam'): App.Locals => ({
	user: { id: 'u1', email: 'sam@example.com', name: rota ?? 'Guest' },
	rota,
	role: roles.includes('coordinator')
		? 'coordinator'
		: roles.includes('volunteer')
			? 'volunteer'
			: 'guest',
	roles,
	shared: false,
	onRota: true
});
const NOT_COORDINATORS: AnyRole[][] = [
	['volunteer'],
	['volunteer', 'worship'],
	['volunteer', 'editor'],
	['guest', 'viewer'],
	['guest', 'editor'],
	['guest', 'worshipLead']
];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({
		url: new URL('https://hub.example/admin/people/Jordan'),
		depends: () => {},
		params: { name: 'Jordan' },
		...ev
	});
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
async function refused(p: Promise<unknown>) {
	try {
		await p;
		expect.unreachable();
	} catch (e) {
		expect(isRedirect(e) || (isHttpError(e) && e.status === 403)).toBe(true);
	}
}

describe('the naming check tells an editor nothing about who is under 18', () => {
	const save = async (roles: AnyRole[], caption: string) => {
		const m = await picture();
		return call(mediaPage.actions.save, {
			locals: locals(roles, 'Pat'),
			params: { id: m.id },
			request: form({ alt: 'A placeholder picture', caption, release: 'on', releaseBy: 'Pat' })
		});
	};

	it('refuses any Roster name the same way for someone without minors.read', async () => {
		await mark();
		const editor: AnyRole[] = ['guest', 'editor'];
		const minor = await save(editor, 'Jordan at the desk');
		const adult = await save(editor, 'Sam at the desk');
		expect(minor?.status).toBe(400);
		expect(adult).toEqual(minor);
		expect((await save(editor, 'The booth on a Sunday'))?.saved).toBe('Saved');
	});

	it('lets a leader name an adult and still refuses an under-18', async () => {
		await mark();
		const leader: AnyRole[] = ['volunteer', 'coordinator'];
		expect((await save(leader, 'Sam at the desk'))?.saved).toBe('Saved');
		expect((await save(leader, 'Jordan at the desk'))?.status).toBe(400);
	});
});

describe('only leaders and admins see or change under-18 records', () => {
	beforeEach(async () => {
		await mark();
		await saveGuardian(db, 'Jordan', GUARDIAN, 'Pat', NOW);
	});

	it('refuses every other role on the pages and every action', async () => {
		for (const roles of NOT_COORDINATORS) {
			const who = locals(roles);
			await refused(call(listPage.load, { locals: who }));
			await refused(call(personPage.load, { locals: who }));
			for (const action of ['minorMark', 'minorGuardian', 'minorConsent', 'minorRemove'] as const)
				await refused(call(personPage.actions[action], { locals: who, request: form({}) }));
			for (const action of ['addPerson', 'removePerson', 'adultAgreed'] as const)
				await refused(
					call(mediaPage.actions[action], {
						locals: who,
						params: { id: 'x' },
						request: form({ person: 'Jordan' })
					})
				);
		}
		expect((await getMinor(db, 'Jordan', TODAY))?.guardian?.name).toBe(GUARDIAN.name);
	});

	it('shows a leader the record and the list', async () => {
		const who = locals(['volunteer', 'coordinator'], 'Pat');
		const page = await call(personPage.load, { locals: who });
		expect(page.under18.record.guardian.name).toBe(GUARDIAN.name);
		const list = await call(listPage.load, { locals: who });
		expect(list.minors).toMatchObject([{ person: 'Jordan', guardianOnFile: true }]);
		expect(leaks(list)).toEqual([]);
		// The Roster's chip: the AV Roster is a view of People now (/my/team/people, streamed).
		const roster = await call(teamPage.load, {
			locals: who,
			url: new URL('https://hub.example/my/team/people')
		});
		expect((await roster.roster).under18).toBe(1);
		// The Schedule desk (now the full rota's Edit switch, docs/LEADER-PAGES-PLAN.md step 2).
		expect(leaks(await scheduleDesk(db, who.roles, TODAY, 'av'))).toEqual([]);
	});

	it('edits the person named in the address, whatever the form says', async () => {
		const who = locals(['volunteer', 'coordinator'], 'Pat');
		await call(personPage.actions.minorMark, {
			locals: who,
			params: { name: 'Sam' },
			request: form({ person: 'Jordan', month: '5', year: '2028' })
		});
		expect((await minorsNow(db, TODAY)).get('sam')?.turns18).toBe('2028-05');
		expect((await minorsNow(db, TODAY)).get('jordan')?.turns18).toBe('2027-03');
	});

	it('keeps guardian details out of the directory, search, notices and the volunteer pages', async () => {
		const seen = async (rota: string, roles: AnyRole[]) => ({
			// The index is compared whole: the public page words in it may say "under 18".
			index: await buildSearchIndex(db, { roles, rota, today: TODAY, now: NOW }),
			notices: await forYou(db, { rota, key: rota, roles, today: TODAY, now: NOW.toISOString() }),
			directory: await call(teamPage.load, { locals: locals(roles, rota) }),
			details: await call(detailsPage.load, { locals: locals(roles, rota) })
		});
		const viewers: [string, AnyRole[]][] = [
			['Sam', ['volunteer']],
			['Jordan', ['volunteer']],
			['Pat', ['volunteer', 'coordinator']]
		];
		for (const [rota, roles] of viewers) {
			const marked = await seen(rota, roles);
			expect(leaks(marked)).toEqual([]);
			expect(JSON.stringify([marked.notices, marked.directory])).not.toMatch(
				/under.?18|guardian|consent/i
			);
			// Search is exactly what it would be with no under-18 records at all.
			await db.prepare(`ALTER TABLE minors RENAME TO minors_aside`).run();
			await db.prepare(`CREATE TABLE minors AS SELECT * FROM minors_aside WHERE 0`).run();
			const plain = await seen(rota, roles);
			await db.prepare(`DROP TABLE minors`).run();
			await db.prepare(`ALTER TABLE minors_aside RENAME TO minors`).run();
			expect(marked.index).toEqual(plain.index);
		}
	});

	it('shows the under-18 their own consent and yes or no, and an adult nothing', async () => {
		const mine = await call(detailsPage.load, { locals: locals(['volunteer'], 'Jordan') });
		expect(mine.under18).toMatchObject({ guardianOnFile: true, sharingLocked: true });
		expect(mine.profile.sharingLocked).toBe(true);
		const adult = await call(detailsPage.load, { locals: locals(['volunteer'], 'Sam') });
		expect(adult.under18).toBeNull();
		expect(adult.profile.sharingLocked).toBe(false);
	});

	it('refuses a locked switch posted by hand', async () => {
		await call(detailsPage.actions.sharing, {
			locals: locals(['volunteer'], 'Jordan'),
			request: form({ showEmail: 'on', showPhone: 'on', phone: '555 010 0000' })
		});
		expect(await getProfile(db, 'Jordan')).toMatchObject({ showEmail: false, showPhone: false });
	});

	it('tells an editor a picture is held, never for whom', async () => {
		const m = await picture();
		await linkPerson(db, m.id, 'Jordan', 'Pat', NOW);
		const data = await call(mediaPage.load, {
			locals: locals(['guest', 'editor'], 'Casey'),
			params: { id: m.id }
		});
		expect(data.under18).toBeNull();
		expect(data.media.held).toBe(true);
		expect(JSON.stringify(data)).not.toContain('Jordan');
	});

	it('nothing about minors is sent to the Sheet', async () => {
		const sheet = await import('./sheet');
		const spy = vi.spyOn(sheet, 'callAction');
		await consent({ website: 'yes', sharing: 'yes' });
		await removeMark(db, 'Jordan', 'Pat', NOW);
		expect(spy).not.toHaveBeenCalled();
		spy.mockRestore();
	});
});

describe('Needs you', () => {
	const base = {
		cant: [],
		asked: 0,
		offers: [],
		weeks: [],
		enquiries: 0,
		signOffs: [],
		sync: 'ok' as const
	};

	it('has a row for an under-18 with no guardian contact', () => {
		expect(adminQueue({ ...base, noGuardian: ['Jordan'] })).toMatchObject([
			{ key: 'guardian', href: '/admin/people/Jordan#under-18' }
		]);
		expect(adminQueue({ ...base, noGuardian: ['Jordan', 'Sam'] })[0].href).toBe(
			'/admin/people/safeguarding?view=under-18'
		);
		expect(adminQueue(base)).toEqual([]);
	});
});
