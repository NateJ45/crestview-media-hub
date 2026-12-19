// A special service stands alone (docs/FEATURE-RULES.md "Live Sunday mode", "Worship documents"): its
// own order, files and live run, over the real migrations and through the real routes. An ordinary
// Sunday runs start to finish, then a special, then two specials on one date. Placeholder names only.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Calling a service is shelved (sunday-shelf.ts): these run with the shelf lifted, as live.spec.ts.
vi.mock('#lib/sunday-shelf.js', () => ({
	SHELVED_SUNDAY: [],
	SHELVED_ADMIN: [],
	sundayShelved: () => false
}));

import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { tvCrew, tvOrders } from '#lib/booth-tv.js';
import { defaultOrder } from '#lib/order-doc.js';
import { filesByService } from '#lib/worship.js';
import { dayServices } from '#lib/day-services.js';
import type { LiveState } from '#lib/live-run.js';
import type { Snapshot } from '#lib/rota-types.js';
import { newOrderItemId } from '#lib/order-doc.js';
import type { ServiceItem } from '#lib/service-order.js';
import { imHere } from './arrivals';
import { memoryD1 } from './d1-sqlite.testutil';
import { servicesInRange } from './db';
import { docx, SAMPLE_ORDER, type TestBlock } from './docx.testutil';
import { loadServiceDays } from './live-board';
import { listRuns, preflightOn, runsOn, visitsOf } from './live';
import { liveStarts } from './live-page';
import { pickTarget, runTargets } from './live-plan';
import { liveRunFor } from './recap-live';
import { pdf, SAMPLE_PDF_ORDER } from './pdf.testutil';
import { seedRota } from './rota-seed.testutil';
import { slotStates } from './confirmations';
import { staffSlots } from './staff-data';
import { getServiceOrder, shareServiceOrder, startServiceOrder } from './service-orders';
import { filesPart } from './service-page/files';
import { dayOrders, orderViews } from './service-page/order';
import { loadOrder } from './team-order';
import { loadThisSunday } from './team-sundays';
import { docsForSunday, importDoc, moveWorshipDoc, uploadWorshipDoc } from './worship-docs';

type Db = ReturnType<typeof memoryD1>;
const env = vi.hoisted(() => {
	// Set before any import below reads it.
	const e = { DB: null as unknown as ReturnType<typeof memoryD1> };
	(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
		env: e
	};
	return e;
});
const callRoute = await import('../../routes/live/call/+server.js');
const meRoute = await import('../../routes/live/me/+server.js');

const SUNDAY = '2026-11-29';
const EVE = '2026-12-24';
const LATE = '2026-12-24#2';
const files = new Map<string, Uint8Array>();
const r2 = {
	put: async (k: string, b: Uint8Array) => void files.set(k, b),
	get: async (k: string) =>
		files.has(k) ? { arrayBuffer: async () => files.get(k)!.slice().buffer } : null
} as unknown as R2Bucket;

async function ready(specials: 1 | 2 = 2, change?: (s: Snapshot) => void): Promise<Db> {
	const db = memoryD1();
	const snap = structuredClone(fixture) as Snapshot;
	if (specials === 1) snap.services = snap.services.filter((s) => s.id !== LATE);
	change?.(snap);
	await seedRota(db, snap);
	env.DB = db;
	return db;
}
/** Church time on a date (Eastern, standard time). */
const at = (date: string, time: string) => vi.setSystemTime(new Date(`${date}T${time}:00-05:00`));

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }));
afterEach(() => vi.useRealTimers());

type Reply = { ok: boolean; message: string; state: LiveState };
async function post(
	route: { POST: (e: never) => unknown },
	rota: string,
	roles: string[],
	body: Record<string, unknown>
): Promise<Reply> {
	const res = (await route.POST({
		locals: {
			user: { id: 'u', email: 'x@example.com', name: rota },
			rota,
			role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
			roles,
			shared: false,
			onRota: true
		},
		url: new URL('https://hub.example/live'),
		request: new Request('https://hub.example/live', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		})
	} as never)) as Response;
	return (await res.json()) as Reply;
}
const call = (body: Record<string, unknown>, rota = 'Robin') =>
	post(callRoute, rota, ['volunteer', 'coordinator'], body);
const me = (rota: string, body: Record<string, unknown>) =>
	post(meRoute, rota, ['volunteer'], body);

const items = (...titles: string[]): ServiceItem[] =>
	titles.map((title) => ({
		id: newOrderItemId(),
		section: 'Service',
		title,
		kind: 'talk',
		who: '',
		length: 0,
		notes: {},
		cues: {},
		songId: null,
		songKey: '',
		setlistId: null
	}));
async function plan(db: Db, serviceId: string, service: string, ...titles: string[]) {
	const s = await startServiceOrder(db, {
		serviceId,
		service,
		items: items(...titles),
		source: 'usual',
		sourceRef: '',
		by: 'Pat'
	});
	expect(s.ok).toBe(true);
	const row = (await getServiceOrder(db, serviceId, service))!;
	expect(
		(await shareServiceOrder(db, { serviceId, service, expectedVersion: row.version, by: 'Pat' }))
			.ok
	).toBe(true);
}

/** Go through every item to the end; what the screens were shown on the way. */
async function runThrough(first: LiveState): Promise<string[]> {
	const seen: string[] = [];
	let s = first;
	const list = s.run!.order.sections.flatMap((x) => x.items.map((i) => i.title));
	for (let n = 0; n < list.length; n++) {
		expect(s.run!.current).toBe(n);
		seen.push(list[n]);
		vi.setSystemTime(new Date(Date.now() + 30_000));
		const r = await call({ action: 'go', runId: s.run!.id, from: n, to: n + 1 });
		expect(r.message).toBe('');
		s = r.state;
	}
	expect(s.run).toMatchObject({ state: 'ended', endReason: 'last' });
	return seen;
}
const startsOf = async (db: Db, date: string) =>
	liveStarts(db, await loadThisSunday(db, 'Robin', date, { exact: true }));

describe('an ordinary Sunday', () => {
	it('runs 9:00 and 11:00 from start to finish, each with its own order, people and history', async () => {
		const db = await ready();
		await plan(db, SUNDAY, 'Contemporary', 'Nine o clock welcome', 'Nine o clock song');
		await plan(
			db,
			SUNDAY,
			'Traditional',
			'Eleven o clock prelude',
			'Eleven o clock hymn',
			'Blessing'
		);
		at(SUNDAY, '08:30');
		const starts = await startsOf(db, SUNDAY);
		expect(starts.map((s) => s.key).sort()).toEqual([
			`${SUNDAY}|Contemporary`,
			`${SUNDAY}|Traditional`
		]);
		const ran: string[][] = [];
		for (const [time, s] of [
			['09:00', starts[0]],
			['11:00', starts[1]]
		] as const) {
			at(SUNDAY, time);
			const r = await call({ action: 'start', key: s.key, service: s.service });
			expect(r).toMatchObject({ ok: true, state: { run: { serviceId: SUNDAY, name: '' } } });
			expect(r.state.run!.service).toBe(s.service);
			// The other service cannot start on top of it, and the message says which is on.
			const other = starts.find((x) => x !== s)!;
			const busy = await call({ action: 'start', key: other.key });
			expect(busy.message).toBe(`The ${s.service} service is being called. End it first.`);
			const { day } = await loadServiceDays(db, await loadThisSunday(db, 'Robin', SUNDAY));
			expect(day[s.key].phase).toBe('live');
			expect(day[other.key].phase).not.toBe('live');
			ran.push(await runThrough(r.state));
		}
		expect(ran.find((x) => x.length === 2)![0]).toBe('Nine o clock welcome');
		expect(ran.find((x) => x.length === 3)![0]).toBe('Eleven o clock prelude');
		const runs = await runsOn(db, SUNDAY);
		expect(runs.map((r) => r.state)).toEqual(['ended', 'ended']);
		expect(runs.map((r) => r.service)).toEqual(starts.map((s) => s.service));
		for (const r of runs)
			expect((await visitsOf(db, r.id)).map((v) => v.item)).toEqual(
				r.order.sections.flatMap((x) => x.items).map((_, i) => i)
			);
		expect((await liveRunFor(db, SUNDAY))!.summary).toContain('Contemporary:');
	});

	it('still starts from a tab left open on the version before, which names the service alone', async () => {
		await ready();
		at(SUNDAY, '09:00');
		const r = await call({ action: 'start', service: 'Contemporary' });
		expect(r.state.run).toMatchObject({
			service: 'Contemporary',
			serviceId: SUNDAY,
			state: 'live'
		});
		// Nobody shared an order: the usual one, as before.
		expect(r.state.run!.order.sections[0].title).toBe(
			defaultOrder('Contemporary').sections[0].title
		);
	});

	it('keeps "I am here" for each service apart', async () => {
		const db = await ready();
		at(SUNDAY, '08:30');
		const team = await loadThisSunday(db, '', SUNDAY);
		const g = team.rows[0].groups.find((x) => x.service === 'Traditional')!;
		const who = g.members.find((m) => !m.needed)!.name;
		expect((await me(who, { action: 'ready', service: 'Traditional' })).ok).toBe(true);
		expect((await preflightOn(db, SUNDAY)).map((p) => [p.person, p.service])).toEqual([
			[who, 'Traditional']
		]);
	});
});

describe('one special service', () => {
	it('is called from its own order, under its own name, with everyone on its row', async () => {
		const db = await ready(1);
		await plan(db, EVE, 'special', 'Candle lighting', 'Silent night');
		at(EVE, '16:30');
		const starts = await startsOf(db, EVE);
		expect(starts).toMatchObject([
			{ key: `${EVE}|special`, service: 'special', name: 'Christmas Eve, 5:00 pm', time: '5:00 pm' }
		]);
		expect((await me('Pat', { action: 'ready', key: `${EVE}|special` })).ok).toBe(true);
		const { day } = await loadServiceDays(db, await loadThisSunday(db, 'Pat', EVE));
		expect(day[`${EVE}|Traditional`]).toMatchObject({
			phase: 'preflight',
			stations: { Sound: { here: true, ready: true } }
		});
		const r = await call({ action: 'start', key: starts[0].key });
		expect(r.state.run).toMatchObject({
			service: 'special',
			serviceId: EVE,
			name: 'Christmas Eve, 5:00 pm'
		});
		expect(
			r.state.stations
				.map((s) => s.first)
				.filter(Boolean)
				.sort()
		).toEqual(['Lee', 'Morgan', 'Pat']);
		expect(await runThrough(r.state)).toEqual(['Candle lighting', 'Silent night']);
		expect((await liveRunFor(db, EVE))!.summary).toContain('Christmas Eve, 5:00 pm: ');
	});

	it('never borrows the usual order: with none of its own it cannot start', async () => {
		const db = await ready(1);
		at(EVE, '17:00');
		const r = await call({ action: 'start', key: `${EVE}|special` });
		expect(r).toMatchObject({ ok: false, state: { run: null } });
		expect(r.message).toContain('There is no order to call');
		// Nor from an old tab that asks for "Traditional".
		expect((await call({ action: 'start', service: 'Traditional' })).ok).toBe(false);
		expect(await listRuns(db)).toEqual([]);
	});

	it('on an ordinary Sunday leaves the 9:00 and 11:00 alone, and they leave it alone', async () => {
		const db = await ready(2, (s) => {
			const eve = s.services.find((x) => x.id === EVE)!;
			s.services.push({ ...structuredClone(eve), id: `${SUNDAY}#2`, date: SUNDAY });
		});
		at(SUNDAY, '09:00');
		const own = `${SUNDAY}#2|special`;
		expect((await startsOf(db, SUNDAY)).map((s) => s.key).sort()).toEqual(
			[own, `${SUNDAY}|Contemporary`, `${SUNDAY}|Traditional`].sort()
		);
		expect((await call({ action: 'start', key: own })).ok).toBe(false);
		const r = await call({ action: 'start', service: 'Traditional' });
		expect(r.state.run!.serviceId).toBe(SUNDAY);
		const { day } = await loadServiceDays(db, await loadThisSunday(db, '', SUNDAY));
		expect(day[`${SUNDAY}|Traditional`].phase).toBe('live');
		expect(day[`${SUNDAY}#2|Traditional`].phase).not.toBe('live');
		await call({ action: 'end', runId: r.state.run!.id });
		await plan(db, `${SUNDAY}#2`, 'special', 'Concert opener');
		const o = await call({ action: 'start', key: own });
		expect(o.state.run).toMatchObject({ serviceId: `${SUNDAY}#2`, service: 'special' });
		const after = (await loadServiceDays(db, await loadThisSunday(db, '', SUNDAY))).day;
		expect(after[`${SUNDAY}#2|Traditional`].phase).toBe('live');
		expect(after[`${SUNDAY}|Contemporary`].phase).not.toBe('live');
	});
});

describe('two special services on one date', () => {
	it('run one after the other with nothing crossing over', async () => {
		const db = await ready(2);
		await plan(db, EVE, 'special', 'Five candle', 'Five carol');
		await plan(db, LATE, 'special', 'Late candle', 'Late carol', 'Late blessing');
		at(EVE, '16:30');
		// A person on the first is here: the second service does not count them.
		await me('Pat', { action: 'here', key: `${EVE}|special` });
		await me('Robin', { action: 'here', key: `${LATE}|special` });
		expect((await preflightOn(db, EVE)).map((p) => [p.person, p.service]).sort()).toEqual([
			['Pat', `${EVE}|special`],
			['Robin', `${LATE}|special`]
		]);
		expect((await me('Pat', { action: 'here', key: `${LATE}|special` })).ok).toBe(false);
		const starts = await startsOf(db, EVE);
		expect(starts.map((s) => s.name)).toEqual([
			'Christmas Eve, 5:00 pm',
			'Christmas Eve, 11:00 pm'
		]);
		// An old tab can only say "Traditional", which could be either: refused, never guessed.
		expect((await call({ action: 'start', service: 'Traditional' })).ok).toBe(false);

		at(EVE, '17:00');
		const a = await call({ action: 'start', key: `${EVE}|special` });
		expect(a.state.stations.map((s) => s.first)).toContain('Pat');
		expect(a.state.stations.map((s) => s.first)).not.toContain('Robin');
		expect((await call({ action: 'start', key: `${LATE}|special` })).message).toBe(
			'Christmas Eve, 5:00 pm is being called. End it first.'
		);
		const during = (await loadServiceDays(db, await loadThisSunday(db, '', EVE))).day;
		expect(during[`${EVE}|Traditional`].phase).toBe('live');
		expect(during[`${LATE}|Traditional`].phase).toBe('before');
		expect(await runThrough(a.state)).toEqual(['Five candle', 'Five carol']);

		at(EVE, '23:00');
		const between = (await loadServiceDays(db, await loadThisSunday(db, '', EVE))).day;
		expect(between[`${EVE}|Traditional`].phase).toBe('done');
		expect(between[`${LATE}|Traditional`].phase).toBe('preflight');
		expect((await startsOf(db, EVE)).map((s) => s.key)).toEqual([`${LATE}|special`]);
		const b = await call({ action: 'start', key: `${LATE}|special` });
		expect(b.state.run!.id).not.toBe(a.state.run!.id);
		expect(await runThrough(b.state)).toEqual(['Late candle', 'Late carol', 'Late blessing']);
		expect((await runsOn(db, EVE)).map((r) => r.serviceId)).toEqual([EVE, LATE]);
	});

	it('"I\'m here" counts at each special the person is on, and no other', async () => {
		const db = await ready(2);
		at(EVE, '16:30');
		expect((await imHere(db, 'Pat', new Date())).ok).toBe(true);
		expect((await preflightOn(db, EVE)).map((p) => p.service)).toEqual([`${EVE}|special`]);
	});

	it('are two on the booth screen, each with its own people and order', async () => {
		const db = await ready(2);
		await plan(db, LATE, 'special', 'Late candle');
		const team = await loadThisSunday(db, '', EVE);
		const rows = await servicesInRange(db, EVE, EVE);
		const o = await loadOrder(db, '', EVE, team);
		const tv = tvOrders(
			dayServices(rows, null),
			await orderViews(db, o, team, { rows, date: EVE })
		);
		expect(tv.map((s) => [s.time, s.items?.map((i) => i.title) ?? null])).toEqual([
			['5:00 pm', null],
			['11:00 pm', ['Late candle']]
		]);
		expect(tvCrew(team).services.map((s) => s.time)).toEqual(['5:00 pm', '11:00 pm']);
	});
});

const dated = (words: string): TestBlock[] =>
	SAMPLE_ORDER.map((b) =>
		typeof b === 'object' && 'center' in b && b.center === 'November 22, 2026'
			? { center: words }
			: b
	);
const NOW = new Date('2026-12-15T15:00:00Z');
const upload = (db: Db, service: string, over: { name?: string; bytes?: Uint8Array } = {}) =>
	uploadWorshipDoc(
		db,
		r2,
		{
			fileName: over.name ?? 'Christmas Eve order.docx',
			bytes: over.bytes ?? docx(dated('December 24, 2026')),
			sunday: EVE,
			service,
			kind: 'order'
		},
		'Pat',
		NOW
	);
const LEAD = {
	roles: ['coordinator', 'worship:lead'] as AnyRole[],
	rota: 'Pat',
	person: 'Pat',
	acting: false
};
const viewsOn = async (db: Db, date: string) =>
	dayOrders(db, LEAD, { rows: await servicesInRange(db, date, date), date, today: '2026-12-15' });
const filesOn = async (db: Db, date: string) =>
	filesPart(db, LEAD, {
		date,
		today: '2026-12-15',
		rows: await servicesInRange(db, date, date),
		team: 'av'
	});

describe('two specials on one date', () => {
	it('keep their jobs apart on the church overview', async () => {
		const rows = await servicesInRange(await ready(2), EVE, EVE);
		const ids = rows.flatMap((r) => staffSlots(r, slotStates(r, [], []))).map((s) => s.id);
		expect(rows).toHaveLength(2);
		expect(ids.length).toBeGreaterThan(2);
		expect(new Set(ids).size).toBe(ids.length);
	});
});

describe('its own files', () => {
	beforeEach(() => void vi.setSystemTime(NOW));

	it('fill and show under the one special they were given to, never the other', async () => {
		const db = await ready(2);
		const r = await upload(db, `${LATE}|special`);
		expect(r).toMatchObject({ ok: true, title: 'Christmas Eve, late service at 11:00 pm' });
		expect(await getServiceOrder(db, LATE, 'special')).toMatchObject({ source: 'document' });
		expect(await getServiceOrder(db, EVE, 'special')).toBeNull();
		const views = await viewsOn(db, EVE);
		expect(views.find((v) => v.serviceId === EVE)).toMatchObject({ from: 'none', docs: [] });
		const late = views.find((v) => v.serviceId === LATE)!;
		expect(late.from).toBe('document');
		expect(late.docs).toHaveLength(1);
		const f = await filesOn(db, EVE);
		expect(filesByService(f.docs!).map((s) => [s.title, s.files.length])).toEqual([
			['Christmas Eve, late service at 11:00 pm', 1]
		]);
		expect(f.fileServices.map((s) => s.key)).toEqual([`${EVE}|special`, `${LATE}|special`]);
	});

	it('keep two files with one name apart, and replace only their own', async () => {
		const db = await ready(2);
		await upload(db, `${EVE}|special`);
		await upload(db, `${LATE}|special`);
		expect((await docsForSunday(db, EVE)).map((d) => d.target).sort()).toEqual(
			[`${EVE}|special`, `${LATE}|special`].sort()
		);
		expect(await upload(db, `${LATE}|special`)).toMatchObject({ replaced: true });
		expect(await docsForSunday(db, EVE)).toHaveLength(2);
	});

	it('wait to be given to one when nothing says which of two is meant', async () => {
		const db = await ready(2);
		const r = await upload(db, '');
		expect((await viewsOn(db, EVE)).map((v) => v.from)).toEqual(['none', 'none']);
		const before = filesByService((await filesOn(db, EVE)).docs!);
		expect(before.map((s) => s.title)).toEqual(['Not given to a service yet']);
		const to = { sunday: EVE, service: `${EVE}|special`, kind: 'order' };
		expect(await moveWorshipDoc(db, r2, (r as { id: string }).id, to, 'Pat', NOW)).toBe('ok');
		expect((await viewsOn(db, EVE)).map((v) => v.from)).toEqual(['document', 'none']);
	});

	it('are the only special service its date has: an emailed file is its own', async () => {
		const db = await ready(1);
		await importDoc(
			db,
			r2,
			{
				messageId: 'm1',
				receivedAt: NOW.toISOString(),
				subject: 'Christmas Eve',
				fileName: '26-12-24 CRESTVIEW ORDER OF WORSHIP.docx',
				data: Buffer.from(docx(dated('December 24, 2026'))).toString('base64')
			},
			NOW
		);
		expect((await viewsOn(db, EVE)).map((v) => v.from)).toEqual(['document']);
		expect(filesByService((await filesOn(db, EVE)).docs!).map((s) => s.title)).toEqual([
			'Christmas Eve, one service at 5:00 pm'
		]);
	});

	it("on a Sunday never become Contemporary's or Traditional's order", async () => {
		const day = '2026-12-20';
		const db = await ready(2, (s) => {
			const eve = s.services.find((x) => x.id === EVE)!;
			s.services.push({
				...structuredClone(eve),
				id: `${day}#2`,
				date: day,
				note: 'Carols, 6:00 pm'
			});
		});
		const before = (await viewsOn(db, day)).filter((v) => v.service !== 'special');
		const r = await uploadWorshipDoc(
			db,
			r2,
			{
				fileName: 'Carols.docx',
				bytes: docx(dated('December 20, 2026')),
				sunday: day,
				service: `${day}#2|special`,
				kind: 'order'
			},
			'Pat',
			NOW
		);
		expect(r.ok).toBe(true);
		const after = await viewsOn(db, day);
		expect(after.filter((v) => v.service !== 'special')).toEqual(before);
		expect(after.find((v) => v.service === 'special')).toMatchObject({ from: 'document' });
	});

	it('read a PDF in whichever of the two layouts fits', async () => {
		const db = await ready(1);
		const r = await upload(db, `${EVE}|special`, {
			name: 'Christmas Eve order.pdf',
			bytes: pdf(SAMPLE_PDF_ORDER)
		});
		expect(r).toMatchObject({ ok: true, parsed: true });
	});

	it('keep their service when it has gone from the date and only the kind is changed', async () => {
		const db = await ready(2);
		const id = ((await upload(db, `${LATE}|special`)) as { id: string }).id;
		db.raw.exec(`DELETE FROM services WHERE id = '${LATE}'`);
		const to = { sunday: EVE, service: `${LATE}|special`, kind: 'other' };
		expect(await moveWorshipDoc(db, r2, id, to, 'Pat', NOW)).toBe('ok');
		expect((await docsForSunday(db, EVE))[0]).toMatchObject({
			kind: 'other',
			target: `${LATE}|special`
		});
		expect(await moveWorshipDoc(db, r2, id, { ...to, sunday: SUNDAY }, 'Pat', NOW)).toBe('invalid');
	});

	it('cannot be given to a service that is not on that date', async () => {
		const db = await ready(2);
		expect((await upload(db, `${SUNDAY}|special`)).ok).toBe(false);
		expect((await upload(db, '2026-12-24#9|special')).ok).toBe(false);
		expect(await docsForSunday(db, EVE)).toEqual([]);
	});
});

describe('which service a screen asked for', () => {
	it('is found by its key, and by the word alone only when that is certain', async () => {
		const db = await ready(2);
		const two = runTargets((await loadThisSunday(db, '', EVE)).rows);
		expect(pickTarget(two, `${LATE}|special`)!.serviceId).toBe(LATE);
		expect(pickTarget(two, 'Traditional')).toBeNull();
		expect(pickTarget(two, 'special')).toBeNull();
		const sunday = runTargets((await loadThisSunday(db, '', SUNDAY)).rows);
		expect(pickTarget(sunday, 'Traditional')!.key).toBe(`${SUNDAY}|Traditional`);
		expect(pickTarget(sunday, 'nothing')).toBeNull();
	});
});

// The migration itself, over rows written by the version before it.
describe('migration 0248', () => {
	const dir = join(process.cwd(), 'migrations');
	const NAME = '0248_special_services_alone.sql';
	const sqlOf = (f: string) => readFileSync(join(dir, f), 'utf8');
	function before() {
		const raw = new DatabaseSync(':memory:');
		raw.exec('PRAGMA foreign_keys = ON');
		for (const f of readdirSync(dir).sort()) if (f < NAME) raw.exec(sqlOf(f));
		raw.exec(`
			INSERT INTO live_runs (id, date, service, service_id, state, order_json, current, standby, rev,
				move_token, started_by, started_at, caller, caller_seen_at, ends_at, ended_at, ended_by,
				end_reason, takeovers, report_good, report_at, report_by) VALUES
				('r1', '2026-12-06', 'Contemporary', '2026-12-06', 'ended', '{"sections":[]}', 4, NULL, 9, 't',
				 'Pat', 'a', 'Sam', 'b', 'c', 'd', 'Sam', 'ended', '[{"at":"x"}]', 'Good', 'e', 'Pat'),
				('r2', '2026-12-13', 'Traditional', '', 'live', '{"sections":[]}', 0, 2, 1, '', 'Pat', 'a', 'Pat',
				 'b', 'c', NULL, NULL, NULL, '[]', '', NULL, NULL);
			INSERT INTO live_visits VALUES ('r1', 1, 0, 'a', 'b'), ('r1', 2, 4, 'b', NULL), ('r2', 1, 0, 'a', NULL);
			INSERT INTO live_flags VALUES ('f1', 'r1', 'Lee', 'Sound', 2, 'a', 'b', 'Pat'), ('f2', 'r2', 'Lee', '', 0, 'a', NULL, NULL);
			INSERT INTO live_presence VALUES ('r2', 'Lee', 'a');
			INSERT INTO live_preflight VALUES ('2026-12-13', 'Traditional', 'Lee', 'a', NULL);
			INSERT INTO worship_docs (id, sunday, service, kind, file_name, mime, bytes, sha256, received_at,
				message_id, imported_at, updated_at, updated_by)
				VALUES ('w1', '2026-12-20', 'Contemporary', 'order', 'a.docx', 'm', 1, 's', 'r', 'm1', 'i', 'u', 'Import');
		`);
		return raw;
	}
	const TABLES = [
		'live_runs',
		'live_visits',
		'live_flags',
		'live_presence',
		'live_preflight',
		'worship_docs'
	];
	const dump = (raw: DatabaseSync) =>
		Object.fromEntries(
			TABLES.map((t) => [
				t,
				raw
					.prepare(`SELECT * FROM ${t} ORDER BY 1, 2, 3`)
					.all()
					.map((r) => {
						const { title: _t, target: _g, ...rest } = r as Record<string, unknown>;
						return rest;
					})
			])
		);

	it('keeps every row, every index and every link, and allows a special run', () => {
		const raw = before();
		const was = dump(raw);
		const indexes = () =>
			raw
				.prepare(
					`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name LIKE 'live_%' AND sql IS NOT NULL ORDER BY name`
				)
				.all();
		const had = indexes();
		raw.exec(sqlOf(NAME));
		expect(dump(raw)).toEqual(was);
		expect(indexes()).toEqual(had);
		expect(raw.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
		for (const t of ['live_visits', 'live_flags', 'live_presence'])
			expect(raw.prepare(`PRAGMA foreign_key_list(${t})`).all()).toMatchObject([
				{ table: 'live_runs', from: 'run_id', to: 'id' }
			]);
		expect(
			raw
				.prepare(
					`SELECT name FROM sqlite_master WHERE name LIKE 'live_%new%' OR name LIKE 'live_copy%'`
				)
				.all()
		).toEqual([]);
		// What the version before it writes still goes in.
		raw.exec(`INSERT INTO live_runs (id, date, service, service_id, state, order_json, current, started_by,
			started_at, caller, caller_seen_at, ends_at)
			SELECT 'r3', '2026-12-24', 'special', '2026-12-24#2', 'ended', '{}', 0, 'p', 'a', 'p', 'a', 'z'`);
		expect(() => raw.exec(`INSERT INTO live_visits VALUES ('nobody', 1, 0, 'a', NULL)`)).toThrow();
		expect(() =>
			raw.exec(`INSERT INTO live_flags VALUES ('f3', 'r2', 'Lee', '', 0, 'a', NULL, NULL)`)
		).toThrow();
	});
});
