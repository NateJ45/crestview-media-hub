// Device ports over the real migrations (node:sqlite). Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { GearInput } from '#lib/gear.js';
import { numberedPorts } from '#lib/gear-ports.js';
import { newPartId } from '#lib/gear-map.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createGear } from './gear';
import { portStamps, portsFor, portsForMany, savePorts } from './gear-ports';

let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const gearInput = (over: Partial<GearInput> = {}): GearInput => ({
	name: 'Desk',
	kind: 'desk',
	job: 'sound',
	room: 'Main Sanctuary',
	purpose: '',
	guides: [],
	state: 'working',
	notes: '',
	...over
});
async function gear(name = 'Desk') {
	const r = await createGear(db, 'Pat', gearInput({ name }));
	if (!r.ok) throw new Error('gear failed');
	return r.id;
}
const port = (name: string, dir: 'in' | 'out' | 'both' = 'in') => ({
	id: newPartId(),
	name,
	dir,
	kind: 'audio' as const
});

describe('savePorts', () => {
	it('saves a whole list in order and reads it back', async () => {
		const id = await gear();
		const list = [port('Ch 1'), port('Ch 2'), port('Main L', 'out')];
		const r = await savePorts(db, 'Pat', id, list, '');
		expect(r).toMatchObject({ ok: true, count: 3 });
		expect((await portsFor(db, id)).map((p) => p.name)).toEqual(['Ch 1', 'Ch 2', 'Main L']);
	});

	it('guards on the stamp it loaded, and a second save with the new stamp works', async () => {
		const id = await gear();
		const a = await savePorts(db, 'Pat', id, [port('Ch 1')], '');
		if (!a.ok) throw new Error('first save');
		const stale = await savePorts(db, 'Sam', id, [port('Ch 9')], '');
		expect(stale).toEqual({ ok: false, stale: true });
		expect((await portsFor(db, id)).map((p) => p.name)).toEqual(['Ch 1']);
		const stamps = await portStamps(db, [id]);
		expect(stamps[id]).toBe(a.at);
		expect(await savePorts(db, 'Sam', id, [port('Ch 9')], a.at)).toMatchObject({ ok: true });
	});

	it('archives a port left out and never deletes it', async () => {
		const id = await gear();
		const keep = port('Ch 1');
		const drop = port('Ch 2');
		const a = await savePorts(db, 'Pat', id, [keep, drop], '');
		if (!a.ok) throw new Error('save');
		await savePorts(db, 'Pat', id, [keep], a.at);
		expect((await portsFor(db, id)).map((p) => p.id)).toEqual([keep.id]);
		const row = db.raw.prepare(`SELECT archived_at FROM gear_ports WHERE id = ?`).get(drop.id) as {
			archived_at: string | null;
		};
		expect(row.archived_at).not.toBeNull();
	});

	it('writes nothing when nothing changed, and keeps the stamp', async () => {
		const id = await gear();
		const list = [port('Ch 1')];
		const a = await savePorts(db, 'Pat', id, list, '');
		if (!a.ok) throw new Error('save');
		const b = await savePorts(db, 'Pat', id, list, 'old-stamp');
		expect(b).toMatchObject({ ok: true, at: a.at });
	});

	it('refuses a bad list in plain words', async () => {
		const id = await gear();
		expect(await savePorts(db, 'Pat', id, [{ ...port('Ch 1'), name: '' }], '')).toMatchObject({
			ok: false,
			problem: expect.stringContaining('name')
		});
		expect(await savePorts(db, 'Pat', id, [port('Ch 1'), port('ch  1')], '')).toMatchObject({
			ok: false,
			problem: expect.stringContaining('Two ports')
		});
		expect(await savePorts(db, 'Pat', id, [port('192.168.0.9')], '')).toMatchObject({ ok: false });
		expect(await savePorts(db, 'Pat', id, [{ ...port('A'), kind: 'x' }], '')).toMatchObject({
			ok: false
		});
		expect(await savePorts(db, 'Pat', id, 'nope', '')).toMatchObject({ ok: false });
	});

	it('never takes over another item’s port id', async () => {
		const a = await gear('Desk');
		const b = await gear('Stagebox');
		const mine = port('Ch 1');
		await savePorts(db, 'Pat', a, [mine], '');
		const r = await savePorts(db, 'Pat', b, [mine], '');
		expect(r).toMatchObject({ ok: false });
		expect(await portsFor(db, b)).toEqual([]);
	});

	it('says missing for gear that is not there', async () => {
		expect(await savePorts(db, 'Pat', '222222', [], '')).toEqual({ ok: false, missing: true });
		expect(await savePorts(db, 'Pat', 'nope', [], '')).toEqual({ ok: false, missing: true });
	});

	it('limits one item to 64 ports', async () => {
		const id = await gear();
		const many = [...numberedPorts('Ch', 64, 'in', 'audio', newPartId), port('One too many')];
		expect(await savePorts(db, 'Pat', id, many, '')).toMatchObject({ ok: false });
		const ok = numberedPorts('Ch', 64, 'in', 'audio', newPartId);
		expect(await savePorts(db, 'Pat', id, ok, '')).toMatchObject({ ok: true, count: 64 });
	});

	it('writes an audit row with ids and a count, never port names', async () => {
		const id = await gear();
		await savePorts(db, 'Pat', id, [port('Secret name')], '');
		const rows = db.raw.prepare(`SELECT detail FROM audit WHERE action = 'gear.ports'`).all() as {
			detail: string;
		}[];
		expect(rows.length).toBe(1);
		expect(rows[0].detail).not.toContain('Secret name');
		expect(rows[0].detail).toContain(id);
	});
});

describe('portsForMany', () => {
	it('reads several items in one query', async () => {
		const a = await gear('Desk');
		const b = await gear('Stagebox');
		await savePorts(db, 'Pat', a, [port('Ch 1'), port('Ch 2')], '');
		await savePorts(db, 'Pat', b, [port('Out 1', 'out')], '');
		let asked = 0;
		const prepare = db.prepare.bind(db);
		db.prepare = (sql: string) => {
			asked++;
			return prepare(sql);
		};
		const all = await portsForMany(db, [a, b, a, 'bad']);
		expect(asked).toBe(1);
		expect(all[a].map((p) => p.name)).toEqual(['Ch 1', 'Ch 2']);
		expect(all[b].map((p) => p.dir)).toEqual(['out']);
	});

	it('returns nothing for no ids without asking the database', async () => {
		let asked = 0;
		const prepare = db.prepare.bind(db);
		db.prepare = (sql: string) => {
			asked++;
			return prepare(sql);
		};
		expect(await portsForMany(db, [])).toEqual({});
		expect(asked).toBe(0);
	});
});
