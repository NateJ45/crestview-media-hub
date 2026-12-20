// Sunday prep over the real migrations (node:sqlite). Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db.js';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import {
	addUsualNeeds,
	archiveNeed,
	archiveSeries,
	archiveSlide,
	restoreNeed,
	restoreSeries,
	isPrepMedia,
	listNeeds,
	listSeries,
	listSlides,
	loopFor,
	moveSlide,
	needsForQueue,
	saveNeed,
	saveSeries,
	saveSlide,
	setNeedStatus
} from './prep';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
	env.DB = db;
});

function media(id: string, o: { release?: boolean; alt?: string } = {}) {
	db.raw
		.prepare(
			`INSERT INTO media (id, name, alt, mime, width, height, sizes, bytes, release_on_file, release_by, release_at, created_at, created_by, updated_at, updated_by)
			 VALUES (?, ?, ?, 'image/jpeg', 1920, 1080, '[640,1920]', 1000, ?, ?, ?, '2026-12-01', 'x', '2026-12-01', 'x')`
		)
		.run(
			id,
			id,
			o.alt ?? 'A plain graphic',
			o.release ? 1 : 0,
			o.release ? 'Jess' : '',
			o.release ? '2026-12-01' : null
		);
}

const series = {
	title: 'Advent',
	firstSunday: '2026-11-29',
	lastSunday: '2026-12-20',
	preachers: 'Sam'
};

describe('series', () => {
	it('saves, edits and archives (never deletes)', async () => {
		const a = await saveSeries(db, '', series, 'Pat');
		if (!a.ok) throw new Error('save failed');
		const b = await saveSeries(db, a.value.id, { ...series, title: 'Advent 2026' }, 'Pat');
		expect(b.ok && b.value.title).toBe('Advent 2026');
		expect(await archiveSeries(db, a.value.id, 'Pat')).toBe(true);
		expect(await listSeries(db)).toHaveLength(0);
		expect(await listSeries(db, { includeArchived: true })).toHaveLength(1);
		expect(await archiveSeries(db, a.value.id, 'Pat')).toBe(false);
		const gone = await saveSeries(db, a.value.id, series, 'Pat');
		expect(gone).toMatchObject({ ok: false, problem: 'missing' });
		expect(await restoreSeries(db, a.value.id, 'Pat')).toBe(true);
		expect(await listSeries(db)).toHaveLength(1);
		expect(await restoreSeries(db, a.value.id, 'Pat')).toBe(false);
	});
	it('takes art only when it is released or ticked as nobody in it', async () => {
		media('art-released', { release: true });
		media('art-graphic');
		const released = await saveSeries(db, '', { ...series, artMedia: 'media:art-released' }, 'Pat');
		expect(released.ok).toBe(true);
		const plain = await saveSeries(db, '', { ...series, artMedia: 'art-graphic' }, 'Pat');
		expect(plain).toMatchObject({ ok: false, problem: 'people' });
		const ticked = await saveSeries(
			db,
			'',
			{ ...series, artMedia: 'art-graphic', artNoPeople: 'on' },
			'Pat'
		);
		expect(ticked.ok).toBe(true);
		const missing = await saveSeries(
			db,
			'',
			{ ...series, artMedia: 'not-there', artNoPeople: 'on' },
			'Pat'
		);
		expect(missing.ok).toBe(false);
		expect(await isPrepMedia(db, 'art-graphic')).toBe(true);
		expect(await isPrepMedia(db, 'other')).toBe(false);
	});
	it('keeps ids only in the audit rows', async () => {
		await saveSeries(db, '', series, 'Pat');
		const rows = db.raw.prepare(`SELECT detail FROM audit WHERE action LIKE 'prep.%'`).all() as {
			detail: string;
		}[];
		expect(rows.length).toBe(1);
		expect(rows[0].detail).not.toContain('Advent');
		expect(rows[0].detail).not.toContain('Sam');
	});
});

describe('what we need', () => {
	it('adds the usual four once, and ticks them off', async () => {
		expect(await addUsualNeeds(db, '2026-12-06', '', 'Pat')).toBe(4);
		expect(await addUsualNeeds(db, '2026-12-06', '', 'Pat')).toBe(0);
		const list = await listNeeds(db, '2026-12-06', '2026-12-06');
		expect(list).toHaveLength(4);
		expect(list[0].dueAt).toBe('2026-12-03T17:00');
		expect(await setNeedStatus(db, list[0].id, 'in', 'Pat')).toBe(true);
		expect(await setNeedStatus(db, list[0].id, 'bogus' as never, 'Pat')).toBe(false);
		expect(await archiveNeed(db, list[1].id, 'Pat')).toBe(true);
		expect(await listNeeds(db, '2026-12-06', '2026-12-06')).toHaveLength(3);
		expect(await restoreNeed(db, list[1].id, 'Pat')).toBe(true);
		expect(await listNeeds(db, '2026-12-06', '2026-12-06')).toHaveLength(4);
		expect(await restoreNeed(db, list[1].id, 'Pat')).toBe(false);
	});
	it('puts a waiting thing due within a day on Needs you, and drops it when in', async () => {
		const r = await saveNeed(
			db,
			'',
			{ sunday: '2026-12-06', what: 'Slides', from: 'Preacher' },
			'Pat'
		);
		if (!r.ok) throw new Error('save failed');
		const now = new Date('2026-12-02T23:00:00Z'); // 23 hours before Thursday 5pm church time
		const rows = await needsForQueue(db, now, '2026-12-02');
		expect(rows.map((n) => n.what)).toEqual(['Slides']);
		const lines = adminQueue(
			queueInputFrom(
				{ confirmCard: { date: null, cant: [] }, weeks: [], offers: [], signOffs: [], prep: rows },
				{ enquiries: 0, day: (i: string) => i, sync: 'ok' }
			)
		);
		expect(lines.find((l) => l.key === 'prep')).toMatchObject({
			kind: 'Prep',
			href: expect.stringMatching(/^\/my\/schedule\/[\w-]+\?tab=files$/)
		});
		expect(await needsForQueue(db, new Date('2026-12-01T10:00:00Z'), '2026-12-01')).toHaveLength(0);
		await setNeedStatus(db, r.value.id, 'in', 'Pat');
		expect(await needsForQueue(db, now, '2026-12-02')).toHaveLength(0);
	});
});

describe('today, once the services are over', () => {
	it('stops chasing what that Sunday needed', async () => {
		await upsertSnapshot(db, structuredClone(fixture) as Snapshot);
		const { date } = db.raw.prepare('SELECT date FROM services ORDER BY date LIMIT 1').get() as {
			date: string;
		};
		const day = date.slice(0, 10);
		const r = await saveNeed(db, '', { sunday: day, what: 'Slides', from: 'Preacher' }, 'Pat');
		if (!r.ok) throw new Error('save failed');
		const early = new Date(`${day}T09:00:00Z`); // before any service, church time
		const late = new Date(`${day}T23:30:00Z`); // evening, church time
		expect(await needsForQueue(db, early, day)).toHaveLength(1);
		expect(await needsForQueue(db, late, day)).toHaveLength(0);
	});
});

describe('the loop', () => {
	it('shows live slides in order and drops an ended one by itself', async () => {
		media('slide-a', { release: true });
		media('slide-b');
		const base = { kind: 'slide', startsOn: '2026-12-01', seconds: '8' };
		const a = await saveSlide(
			db,
			'',
			{ ...base, title: 'A', media: 'slide-a', endsOn: '2026-12-06' },
			'Pat'
		);
		const b = await saveSlide(
			db,
			'',
			{ ...base, title: 'B', media: 'slide-b', noPeople: 'on' },
			'Pat'
		);
		const c = await saveSlide(
			db,
			'',
			{ ...base, kind: 'countdown', title: 'Count', media: 'slide-a', startsOn: '2026-12-02' },
			'Pat'
		);
		if (!a.ok || !b.ok || !c.ok) throw new Error('save failed');
		expect((await loopFor(db, '2026-12-05')).map((s) => s.title)).toEqual(['Count', 'A', 'B']);
		expect((await loopFor(db, '2026-12-07')).map((s) => s.title)).toEqual(['Count', 'B']);
		expect((await loopFor(db, '2026-12-01')).map((s) => s.title)).toEqual(['A', 'B']);
		// Moving B earlier swaps it with A.
		expect(await moveSlide(db, b.value.id, 'up', 'Pat')).toBe(true);
		expect((await loopFor(db, '2026-12-05')).map((s) => s.title)).toEqual(['Count', 'B', 'A']);
		expect(await moveSlide(db, (await listSlides(db))[0].id, 'up', 'Pat')).toBe(false);
		// Archive, never delete.
		expect(await archiveSlide(db, a.value.id, 'Pat')).toBe(true);
		expect((await loopFor(db, '2026-12-05')).map((s) => s.title)).toEqual(['Count', 'B']);
		expect(db.raw.prepare(`SELECT COUNT(*) AS n FROM prep_slides`).get()).toMatchObject({ n: 3 });
	});
	it('refuses a picture with people and no release, and a picture that lost its release drops off', async () => {
		media('slide-x');
		const r = await saveSlide(
			db,
			'',
			{ title: 'X', media: 'slide-x', startsOn: '2026-12-01' },
			'Pat'
		);
		expect(r).toMatchObject({ ok: false, problem: 'people' });
		media('slide-y', { release: true });
		await saveSlide(db, '', { title: 'Y', media: 'slide-y', startsOn: '2026-12-01' }, 'Pat');
		expect(await loopFor(db, '2026-12-05')).toHaveLength(1);
		db.raw.prepare(`UPDATE media SET release_on_file = 0 WHERE id = 'slide-y'`).run();
		expect(await loopFor(db, '2026-12-05')).toHaveLength(0);
	});
});

describe('who may open what', () => {
	const locals = (...roles: string[]) =>
		({
			role: 'volunteer',
			roles: ['volunteer', ...roles],
			rota: 'Pat',
			user: { id: 'u', email: 'pat@example.com' },
			shared: false
		}) as unknown as App.Locals;
	const event = (path: string, who: App.Locals) => {
		const url = new URL(`https://hub.example.org${path}`);
		return { url, locals: who, request: new Request(url), params: {}, setHeaders: () => {} };
	};
	const thrown = async (fn: () => unknown) => {
		try {
			await fn();
			return null;
		} catch (e) {
			return e;
		}
	};

	it('keeps the leaders pages, the zip and the actions from a volunteer', async () => {
		const mods = {
			needs: await import('../../routes/(admin)/admin/prep/+page.server'),
			series: await import('../../routes/(admin)/admin/prep/series/+page.server'),
			loop: await import('../../routes/(admin)/admin/prep/loop/+page.server')
		};
		for (const [name, mod] of Object.entries(mods)) {
			const e = await thrown(() => mod.load(event('/x', locals('volunteer')) as never));
			expect(isHttpError(e) && e.status, `${name} load`).toBe(403);
			for (const [act, fn] of Object.entries(mod.actions)) {
				const r = await thrown(() => (fn as (e: unknown) => unknown)(event('/x', locals())));
				expect(isHttpError(r) && r.status, `${name} ${act}`).toBe(403);
			}
		}
		const zip = await import('../../routes/(admin)/admin/prep/loop/zip/+server');
		const z = await thrown(() => zip.GET(event('/x', locals()) as never));
		expect(isHttpError(z) && z.status).toBe(403);
	});
	it('sends a signed-out player to sign-in and lets a volunteer read it', async () => {
		const player = await import('../../routes/loop/+page.server');
		const out = await thrown(() =>
			player.load(
				event('/loop', { role: null, roles: [], rota: null, user: null } as never) as never
			)
		);
		expect(isRedirect(out)).toBe(true);
		const ok = (await player.load(event('/loop', locals()) as never)) as { slides: unknown[] };
		expect(ok.slides).toEqual([]);
		const team = await import('../../routes/(team)/my/series/+page.server');
		const seen = (await team.load(event('/my/series', locals()) as never)) as { series: unknown[] };
		expect(seen.series).toEqual([]);
	});
	it('sends the team only what is not a leaders working note', async () => {
		await saveSeries(
			db,
			'',
			{ ...series, firstSunday: '2099-01-03', lastSunday: '2099-01-24', artDue: '2098-12-01' },
			'Pat'
		);
		const team = await import('../../routes/(team)/my/series/+page.server');
		const seen = (await team.load(event('/my/series', locals()) as never)) as {
			series: Record<string, unknown>[];
		};
		expect(seen.series).toHaveLength(1);
		expect(Object.keys(seen.series[0])).not.toContain('artDue');
		expect(Object.keys(seen.series[0])).not.toContain('artStatus');
	});
});
