// Booth links in D1 (the real migrations on node:sqlite): everything starts off; while off only
// "last heard from" is kept; while on the latest status and OBS's timeline are; switching off
// forgets the status; the lamps and the live state follow; the recap counts the stream.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { boothNow, listIntegrations, recordBooth, setIntegration, streamEvents } from './booth';
import { liveState } from './live-view';

const now = new Date('2026-12-06T15:00:00Z');
const later = (s: number) => new Date(now.getTime() + s * 1000);
const pp = (presentation: string) => ({ type: 'pp.status', connected: true, presentation });
const obs = { type: 'obs.status', connected: true, streaming: true, recording: true, dropped: 0 };

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

describe('booth links', () => {
	it('start off, read only, never heard from', async () => {
		const rows = await listIntegrations(db);
		expect(rows.map((r) => [r.product, r.enabled, r.mode, r.heardAt])).toEqual([
			['obs', false, 'read', null],
			['propresenter', false, 'read', null],
			['x32', false, 'read', null]
		]);
		expect((await boothNow(db, now)).lamps).toBeNull();
	});

	it('while off: keeps only when it was heard from, never what it said', async () => {
		await recordBooth(db, [pp('Sermon'), { type: 'obs.event', event: 'stream-start', n: 0 }], now);
		const rows = await listIntegrations(db);
		const p = rows.find((r) => r.product === 'propresenter')!;
		expect(p.heardAt).toBe(now.toISOString());
		const raw = db.raw.prepare('SELECT state FROM integrations').all();
		expect(raw.every((r) => r.state === null)).toBe(true);
		expect(await streamEvents(db, '2026-12-06')).toEqual([]);
	});

	it('while on: the latest status and the timeline; refused shapes are dropped', async () => {
		await setIntegration(db, 'obs', true, 'Nathan', now);
		await setIntegration(db, 'propresenter', true, 'Nathan', now);
		const wrote = await recordBooth(
			db,
			[
				obs,
				pp('Sermon'),
				{ type: 'obs.event', event: 'stream-start', n: 0 },
				{ type: 'pp.status', connected: true, presentation: 'x', slideText: 'lyrics' }
			],
			now
		);
		expect(wrote).toBe(3);
		const b = await boothNow(db, later(5));
		expect(b.presentation).toBe('Sermon');
		expect(b.lamps!.map((l) => l.readout)).toEqual(['Streaming', 'Ready']);
		expect(JSON.stringify(db.raw.prepare('SELECT * FROM integrations').all())).not.toContain(
			'lyrics'
		);
		expect(await streamEvents(db, '2026-12-06')).toEqual([
			{ at: now.toISOString(), kind: 'stream-start', n: 0 }
		]);
		const audit = db.raw
			.prepare("SELECT action FROM audit WHERE action = 'integration.switch'")
			.all();
		expect(audit).toHaveLength(2);
	});

	it('an unchanged status writes nothing for half a minute', async () => {
		await setIntegration(db, 'propresenter', true, 'Nathan', now);
		await recordBooth(db, [pp('Sermon')], now);
		expect(await recordBooth(db, [pp('Sermon')], later(10))).toBe(0);
		expect(await recordBooth(db, [pp('Sermon')], later(40))).toBe(1);
		expect(await recordBooth(db, [pp('Reading')], later(41))).toBe(1);
	});

	it('switching off forgets the status, and a stale title makes no offer', async () => {
		await setIntegration(db, 'propresenter', true, 'Nathan', now);
		await recordBooth(db, [pp('Sermon')], now);
		expect((await boothNow(db, later(11 * 60))).presentation).toBeNull();
		await setIntegration(db, 'propresenter', false, 'Nathan', now);
		const raw = db.raw
			.prepare("SELECT state FROM integrations WHERE product = 'propresenter'")
			.get();
		expect(raw?.state).toBeNull();
		expect((await boothNow(db, now)).lamps).toBeNull();
	});

	it('the live state carries lamps only for booth.status, and no offer without a run', async () => {
		await setIntegration(db, 'obs', true, 'Nathan', now);
		await recordBooth(db, [obs], now);
		const team = await liveState(
			db,
			{ rota: 'Sam Placeholder', roles: ['volunteer', 'av:member'] },
			later(5)
		);
		expect(team.booth?.[0]).toMatchObject({ key: 'obs', readout: 'Streaming' });
		expect(team.offer).toBeNull();
		const band = await liveState(db, { rota: null, roles: ['guest', 'worship:member'] }, later(5));
		expect(band.booth).toBeNull();
	});
});
