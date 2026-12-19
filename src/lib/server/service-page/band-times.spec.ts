// The band's section of the service page's Times, and the band desk's writes now made from the
// service page (docs/LEADER-PAGES-PLAN.md step 11), over the real migrations (node:sqlite): who reads
// the rehearsal words, the notes, what is short and who is away; the switch and the words refused to
// everyone but a worship leader, each on the version the page saw; a worship team person who is not on
// the band yet put on a seat by the pick; and the old desk address still answering its actions.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../../fixtures/snapshot.json';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import { bandDeskForward, placesForward } from '#lib/leader-forwards.js';
import type { Snapshot } from '#lib/rota-types.js';
import { addAway } from '../away-store';
import {
	ensureBandServices,
	listBandPeople,
	listBandServices,
	setBandMember,
	setBandService,
	setBandSlot
} from '../band-rota';
import { saveRehearsal } from '../band-rehearsal';
import { memoryD1 } from '../d1-sqlite.testutil';
import { servicesInRange } from '../db';
import { saveHubSettings } from '../hub-settings';
import { seedRota } from '../rota-seed.testutil';
import { addTeamMember } from '../team-members';
import type { ServiceDay, ServiceViewer } from './context';
import { timesPart } from './times';

const SUNDAY = '2026-12-06';
const TODAY = '2026-11-30';
const KEY = `${SUNDAY}:cont`;
const SALT = 'a-test-secret';

const env: { DB: ReturnType<typeof memoryD1>; BETTER_AUTH_SECRET: string } = {
	DB: null as never,
	BETTER_AUTH_SECRET: SALT
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
// Anything that reads cloudflare:workers is imported after the platform above is set.
const { bandDeskActions, bandServiceActions } = await import('../band-desk-actions');
const { leadActionsWith } = await import('./lead-actions');
const oldDesk = await import('../../../routes/(admin)/admin/worship/band/+page.server.js');

const worshipLead: AnyRole[] = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const worshipMember: AnyRole[] = rolesOf('volunteer', [], ['worship:member']);
const coordinator: AnyRole[] = rolesOf('coordinator');
const volunteer: AnyRole[] = rolesOf('volunteer');
const pastor: AnyRole[] = ['guest', 'pastor'];

const viewer = (roles: AnyRole[], person = 'Lee'): ServiceViewer => ({
	roles,
	rota: person,
	person,
	acting: false
});
async function part(
	db: ReturnType<typeof memoryD1>,
	roles: AnyRole[],
	person = 'Lee',
	opts: { bandSalt?: string; date?: string; today?: string } = {}
) {
	const date = opts.date ?? SUNDAY;
	const rows = await servicesInRange(db, date, date);
	const day: ServiceDay = { date, today: opts.today ?? TODAY, rows, team: 'av' };
	return timesPart(db, viewer(roles, person), day, { bandSalt: opts.bandSalt });
}

async function ready(band = true) {
	const db = memoryD1();
	env.DB = db;
	await seedRota(db, structuredClone(fixture) as Snapshot);
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: band }, 'test', 'Pat');
	if (band) {
		await setBandMember(db, { rota: 'Sam', on: true, expected: false, by: 'Pat' });
		await ensureBandServices(db, '2026-11-20', '2027-01-31', 'Pat');
	}
	return db;
}
const service = async (db: ReturnType<typeof memoryD1>, key = KEY) =>
	(await listBandServices(db, SUNDAY, SUNDAY)).find((s) => s.key === key)!;
const locals = (roles: AnyRole[], rota = 'Robin'): App.Locals =>
	({
		user: { id: `u-${rota}`, email: 'robin@example.org', name: rota },
		rota,
		role: 'volunteer',
		roles,
		shared: false,
		onRota: true
	}) as unknown as App.Locals;
const post = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/my/schedule/2026-12-06', { method: 'POST', body: f });
};
const url = new URL('https://hub.example/my/schedule/2026-12-06');
async function call(
	fn: (e: never) => Promise<unknown>,
	roles: AnyRole[],
	fields: Record<string, string>
) {
	try {
		return (await fn({ request: post(fields), locals: locals(roles), url } as never)) as {
			status?: number;
			data?: Record<string, unknown>;
			message?: string;
		};
	} catch (e) {
		if (isHttpError(e)) return { status: e.status };
		throw e;
	}
}

beforeEach(() => {
	env.DB = memoryD1();
});

describe('what each reader of the band sees', () => {
	it('shows the words to a band reader and the notes only to a worship leader or a seat holder', async () => {
		const db = await ready();
		const s = await service(db);
		await setBandService(db, {
			serviceKey: KEY,
			version: s.version,
			rehearsalAt: 'Thursday, 7 pm, the sanctuary',
			notes: 'Bring the capo',
			by: 'Pat'
		});
		const drums = (await service(db)).seats.find((x) => x.positionId === 'drums')!;
		await setBandSlot(db, {
			serviceKey: KEY,
			positionId: 'drums',
			seat: drums.seat,
			person: 'Sam',
			expected: '',
			by: 'Pat'
		});
		const mine = (await part(db, worshipMember, 'Sam'))!.band!;
		expect(mine.services.map((x) => [x.title, x.words, x.notes])).toEqual([
			['Contemporary', 'Thursday, 7 pm, the sanctuary', 'Bring the capo']
		]);
		// A coordinator reads the band (the old desk showed them the rehearsal words) but not its notes.
		const desk = (await part(db, coordinator))!.band!;
		expect(desk.edit).toBe(false);
		expect(desk.services.map((x) => [x.words, x.notes])).toEqual([
			['Thursday, 7 pm, the sanctuary', '']
		]);
		expect(JSON.stringify(desk)).not.toContain('Bring the capo');
		// A worship member with no seat: the words, not the notes.
		expect((await part(db, worshipMember, 'Robin'))!.band!.services[0].notes).toBe('');
		// Nobody who cannot read the band gets any of it.
		expect((await part(db, volunteer))!.band).toBeUndefined();
	});

	it('is absent while the band switch is off', async () => {
		const db = await ready(false);
		expect((await part(db, worshipLead))!.band).toBeUndefined();
	});

	it('leaves the words to the rehearsal row when the band has a structured one', async () => {
		const db = await ready();
		const s = await service(db);
		await setBandService(db, {
			serviceKey: KEY,
			version: s.version,
			rehearsalAt: 'Thursday evening',
			by: 'Pat'
		});
		expect((await part(db, worshipMember))!.band!.services[0].words).toBe('Thursday evening');
		await saveRehearsal(db, {
			serviceKey: KEY,
			input: { date: '2026-12-03', time: '19:00', place: 'Sanctuary', note: '' },
			by: 'Pat'
		});
		const t = (await part(db, worshipMember))!;
		expect(t.rehearsals).toHaveLength(1);
		expect(t.band!.services[0].words).toBe('');
	});

	it('gives a worship leader the services without a band, who is short and who is away', async () => {
		const db = await ready();
		await addAway(db, {
			person: 'Sam',
			kind: 'date',
			from: SUNDAY,
			to: SUNDAY,
			by: 'Sam',
			source: 'self'
		} as never);
		const lead = (await part(db, worshipLead, 'Robin', { bandSalt: SALT }))!.band!;
		expect(lead.edit).toBe(true);
		const trad = lead.services.find((x) => x.title === 'Traditional')!;
		expect(trad).toMatchObject({ needed: false, away: '', short: [] });
		const cont = lead.services.find((x) => x.title === 'Contemporary')!;
		expect(cont.needed).toBe(true);
		expect(cont.short).toContain('leader');
		expect(cont.away).toMatch(/^Sam/);
		// The coordinator reads the same band but neither who is away nor the services without one.
		const read = (await part(db, coordinator))!.band;
		expect(read?.services.map((x) => x.title) ?? []).not.toContain('Traditional');
		expect(JSON.stringify(read ?? {})).not.toContain('Sam');
		// The open seats are listed for the pick.
		expect(lead.open.length).toBeGreaterThan(0);
	});

	it('offers a worship team person not on the band yet only to a worship leader, on a coming date', async () => {
		const db = await ready();
		await addTeamMember(
			db,
			{ subject: 'Lee', kind: 'rota', team: 'worship', level: 'member' },
			'Pat'
		);
		const lead = (await part(db, worshipLead, 'Robin', { bandSalt: SALT }))!.band!;
		expect(lead.addable.map((a) => a.label)).toContain('Lee');
		expect((await part(db, worshipLead, 'Robin'))!.band!.addable).toEqual([]);
		expect((await part(db, coordinator, 'Lee', { bandSalt: SALT }))!.band?.addable ?? []).toEqual(
			[]
		);
		const past = (await part(db, worshipLead, 'Robin', { bandSalt: SALT, today: '2026-12-20' }))!;
		expect(past.band?.addable ?? []).toEqual([]);
	});
});

describe('the writes from the service page', () => {
	it('turns the band on and off on the version the page saw, for a worship leader only', async () => {
		const db = await ready();
		const trad = await service(db, `${SUNDAY}:trad`);
		const fields = { serviceKey: trad.key, version: String(trad.version), needed: 'yes' };
		for (const roles of [volunteer, coordinator, worshipMember, pastor])
			expect((await call(bandServiceActions.bandNeeded, roles, fields)).status, String(roles)).toBe(
				403
			);
		expect((await service(db, trad.key)).needed).toBe(false);
		expect((await call(bandServiceActions.bandNeeded, worshipLead, fields)).message).toMatch(
			/needed/
		);
		expect((await service(db, trad.key)).needed).toBe(true);
		// The same press again is stale: refused, nothing changed.
		expect((await call(bandServiceActions.bandNeeded, worshipLead, fields)).status).toBe(409);
		const back = await call(bandServiceActions.bandNeeded, worshipLead, {
			serviceKey: trad.key,
			version: String((await service(db, trad.key)).version),
			needed: 'no'
		});
		expect(back.message).toMatch(/No band/);
		expect((await service(db, trad.key)).needed).toBe(false);
	});

	it('saves the rehearsal words and notes only, on the version seen, and leaves call time and the switch alone', async () => {
		const db = await ready();
		const s = await service(db);
		await setBandService(db, { serviceKey: KEY, version: s.version, callTime: '08:15', by: 'Pat' });
		const v = (await service(db)).version;
		const fields = { serviceKey: KEY, version: String(v), rehearsalAt: 'Thu, 7 pm', notes: 'Capo' };
		for (const roles of [volunteer, coordinator, worshipMember, pastor])
			expect((await call(bandServiceActions.bandWords, roles, fields)).status).toBe(403);
		expect((await call(bandServiceActions.bandWords, worshipLead, fields)).message).toBe('Saved.');
		const now = await service(db);
		expect([now.rehearsalAt, now.notes, now.callTime, now.needed]).toEqual([
			'Thu, 7 pm',
			'Capo',
			'08:15',
			true
		]);
		expect((await call(bandServiceActions.bandWords, worshipLead, fields)).status).toBe(409);
		expect(
			(await call(bandServiceActions.bandWords, worshipLead, { ...fields, serviceKey: 'nonsense' }))
				.status
		).toBe(400);
	});

	it('puts a worship team person who is not on the band yet on a seat by the pick', async () => {
		const db = await ready();
		await addTeamMember(
			db,
			{ subject: 'Lee', kind: 'rota', team: 'worship', level: 'member' },
			'Pat'
		);
		const drums = (await service(db)).seats.find((x) => x.positionId === 'drums')!;
		const lead = leadActionsWith() as Record<string, (e: never) => Promise<unknown>>;
		const fields = {
			serviceKey: KEY,
			positionId: 'drums',
			seat: String(drums.seat),
			person: 'Lee',
			expected: ''
		};
		expect((await call(lead.bandSlot, coordinator, fields)).status).toBe(403);
		expect((await service(db)).seats.find((x) => x.positionId === 'drums')!.person).toBe('');
		const r = await call(lead.bandSlot, worshipLead, fields);
		expect(r.status).toBeUndefined();
		expect((await service(db)).seats.find((x) => x.positionId === 'drums')!.person).toBe('Lee');
		// The pick also put Lee on the band, so the seat has a member behind it.
		expect((await listBandPeople(db, { withContact: false })).members.map((m) => m.rota)).toContain(
			'Lee'
		);
	});
});

describe('the old desk address', () => {
	it('answers its three actions as before, each refusing a person without band.manage', async () => {
		const db = await ready();
		const s = await service(db);
		const fields = { serviceKey: KEY, version: String(s.version) };
		for (const name of ['slot', 'needed', 'details'] as const)
			for (const roles of [volunteer, coordinator, worshipMember, pastor])
				expect((await call(oldDesk.actions[name] as never, roles, fields)).status, name).toBe(403);
		expect(Object.keys(oldDesk.actions)).toEqual(Object.keys(bandDeskActions));
		const saved = await call(oldDesk.actions.details as never, worshipLead, {
			...fields,
			needed: 'yes',
			callTime: '9:00',
			rehearsalAt: 'Wed',
			notes: 'Hi'
		});
		expect(saved.message).toBe('Saved.');
		expect((await service(db)).notes).toBe('Hi');
	});

	it('forwards to the date or to Many weeks, keeping the query, after the same checks', async () => {
		const db = await ready();
		const go = async (roles: AnyRole[], path: string) => {
			try {
				await oldDesk.load({
					locals: locals(roles),
					url: new URL(`https://hub.example${path}`)
				} as never);
				return 'no redirect';
			} catch (e) {
				if (isHttpError(e)) return e.status;
				const r = e as { status?: number; location?: string };
				return `${r.status} ${r.location}`;
			}
		};
		expect(await go(worshipLead, '/admin/worship/band?day=2026-12-06')).toBe(
			'308 /my/schedule/2026-12-06?tab=people'
		);
		expect(await go(coordinator, '/admin/worship/band')).toBe('308 /my/schedule?view=weeks');
		expect(await go(pastor, '/admin/worship/band?day=nonsense&x=1')).toBe(
			'308 /my/schedule?x=1&view=weeks'
		);
		expect(await go(volunteer, '/admin/worship/band')).toBe(403);
		await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, bandRota: false }, 'test', 'Pat');
		expect(await go(worshipLead, '/admin/worship/band')).toBe(404);
	});

	it('builds the forward addresses', () => {
		const u = (p: string) => new URL(`https://hub.example${p}`);
		expect(bandDeskForward(u('/admin/worship/band?day=2026-12-13&/slot='))).toBe(
			'/my/schedule/2026-12-13?tab=people'
		);
		expect(bandDeskForward(u('/admin/worship/band?day=2026-02-31'))).toBe(
			'/my/schedule?view=weeks'
		);
		expect(placesForward()).toBe('/my/schedule?view=weeks');
	});
});
