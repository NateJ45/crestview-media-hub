// The cable schedule routes and a new map's starting layout, over the real migrations: who may
// read them, what the rows and the CSV hold. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import type { MapBox, MapInput } from '#lib/gear-map.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { saveMap } from './gear-maps';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const cables = await import('../../routes/(team)/my/gear/map/[id]/cables/+page.server.js');
const csv = await import('../../routes/(team)/my/gear/map/[id]/cables/csv/+server.js');
const editor = await import('../../routes/(admin)/admin/gear/map/[id]/+page.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url: new URL('https://hub.example/x'), depends: () => {}, ...ev });

const box = (id: string, x: number, label: string): MapBox => ({
	id,
	gearId: '',
	label,
	x,
	y: 40,
	w: 160,
	h: 60,
	status: 'installed'
});
const input: MapInput = {
	name: 'Main room',
	room: 'Main Sanctuary',
	width: 1200,
	height: 800,
	boxes: [box('boxaaa', 40, 'Desk'), box('boxbbb', 400, 'Stagebox')],
	lines: [
		{
			id: 'lineaaa',
			from: 'boxbbb',
			to: 'boxaaa',
			kind: 'audio',
			label: 'Snake',
			status: 'installed',
			fromPort: 'Out 1',
			toPort: 'In 3',
			tag: 'Audio 1',
			channels: 16
		}
	]
};
let mapId = '';

beforeEach(async () => {
	env.DB = memoryD1();
	const r = await saveMap(env.DB, 'Pat', '', input, '');
	if (!r.ok) throw new Error('fixture map did not save');
	mapId = r.id;
});

const status = async (fn: () => unknown) => {
	try {
		await fn();
		return 200;
	} catch (e) {
		return isHttpError(e) ? e.status : 500;
	}
};

describe('the cable schedule', () => {
	it('is closed to someone without gear.read, page and CSV alike', async () => {
		const nobody = locals(['volunteer']);
		expect(await status(() => call(cables.load, { locals: nobody, params: { id: mapId } }))).toBe(
			403
		);
		expect(await status(() => call(csv.GET, { locals: nobody, params: { id: mapId } }))).toBe(403);
	});

	it('lists every cable with its ends, tag and channels, and no person', async () => {
		const d = await call(cables.load, { locals: locals(['coordinator']), params: { id: mapId } });
		expect(d.rows).toHaveLength(1);
		expect(d.rows[0]).toMatchObject({
			tag: 'Audio 1',
			from: 'Stagebox',
			fromPort: 'Out 1',
			to: 'Desk',
			toPort: 'In 3',
			channels: 16
		});
		expect(JSON.stringify(d)).not.toMatch(/Pat|updatedBy/);
	});

	it('answers 404 for a map that is not there', async () => {
		expect(
			await status(() =>
				call(cables.load, { locals: locals(['coordinator']), params: { id: 'zzzzzz' } })
			)
		).toBe(404);
	});

	it('downloads plain CSV as an attachment, and can keep one kind', async () => {
		const ev = { locals: locals(['coordinator']), params: { id: mapId } };
		const res: Response = await call(csv.GET, ev);
		expect(res.headers.get('content-type')).toContain('text/csv');
		expect(res.headers.get('content-disposition')).toMatch(
			/^attachment; filename="[a-z0-9-]+\.csv"$/
		);
		const text = await res.text();
		expect(text).toContain('Audio 1,Stagebox,Out 1,Desk,In 3,Audio,Snake,16');
		const none: Response = await call(csv.GET, {
			...ev,
			url: new URL('https://hub.example/x?kind=video')
		});
		expect((await none.text()).trim().split('\r\n')).toHaveLength(1);
	});
});

describe('a new map starts from a layout', () => {
	const open = (q: string) =>
		call(editor.load, {
			locals: locals(['coordinator']),
			params: { id: 'new' },
			url: new URL(`https://hub.example/admin/gear/map/new${q}`)
		});

	it('copies another map with fresh ids, nothing saved', async () => {
		const d = await open(`?start=copy&from=${mapId}&room=Middle%20Sanctuary`);
		expect(d.map.id).toBe('');
		expect(d.map.room).toBe('Middle Sanctuary');
		expect(d.map.boxes).toHaveLength(2);
		expect(d.map.boxes.map((b: MapBox) => b.id)).not.toContain('boxaaa');
		expect(d.map.lines).toHaveLength(1);
		expect(d.map.lines[0].tag).toBe('Audio 1');
	});

	it('refuses a copy of a map that is not there', async () => {
		expect(await status(() => open('?start=copy&from=zzzzzz&room=Hall'))).toBe(404);
	});

	it('offers the two label-only starters and a blank page', async () => {
		const small = await open('?start=small-room');
		expect(small.map.boxes.map((b: MapBox) => b.label)).toEqual(['Desk', 'Stagebox', 'Projector']);
		expect(small.map.boxes.every((b: MapBox) => !b.gearId)).toBe(true);
		const rack = await open('?start=stream-rack');
		expect(rack.map.boxes.map((b: MapBox) => b.label)).toContain('Stream PC');
		const blank = await open('');
		expect(blank.map.boxes).toHaveLength(0);
	});
});
