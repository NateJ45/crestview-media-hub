// The usual order of service over the real migrations: the code order when nothing is saved, a
// draft changing nothing for readers, publish, fall-back on unusable meta, permanent ids, and
// who may open and save the editor. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { ORDERS } from '#lib/content/order.js';
import { ORDER_KIND, cueKey, defaultOrders, orderSlug, rowsFromMeta } from '#lib/order-doc.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, getBySlug, publish } from './documents';
import { getOrderDoc, getUsualOrders, metaOfDoc, saveOrder } from './order-docs';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const screen = await import('../../routes/(admin)/admin/content/order/[slug]/+page.server.js');

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/content/order/traditional');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url, params: { slug: 'traditional' }, depends: () => {}, ...ev });

const jobs = [...ORDERS.Traditional.jobs];
const startRows = async () =>
	rowsFromMeta(metaOfDoc('Traditional', await getOrderDoc(env.DB, 'Traditional')), jobs);

beforeEach(() => {
	env.DB = memoryD1();
});

describe('getUsualOrders', () => {
	it('is the code order with position ids when nothing is saved', async () => {
		const o = await getUsualOrders(env.DB);
		expect(o).toEqual(defaultOrders());
		expect(o.Traditional.sections[0].items[0].id).toBe('0');
		expect(o.Traditional.sections[0].items[1].id).toBe('1');
	});

	it('is not changed by a saved draft', async () => {
		const rows = await startRows();
		rows[0].title = 'Quiet start';
		const r = await saveOrder(env.DB, 'Traditional', rows, 'Rename', 'Pat');
		expect(r.ok).toBe(true);
		expect((await getUsualOrders(env.DB)).Traditional).toEqual(defaultOrders().Traditional);
	});

	it('uses the edit once published: renamed keeps its id, new gets a safe id, archived is hidden, parts group', async () => {
		const rows = await startRows();
		const firstSection = rows[0].section;
		rows[0].title = 'Quiet start';
		rows[1].archived = true;
		rows.splice(2, 0, {
			id: 'brand-new',
			section: firstSection,
			title: 'Moment of quiet',
			kind: 'talk',
			[cueKey('sound')]: 'Hold the room mics'
		});
		const saved = await saveOrder(env.DB, 'Traditional', rows, 'Edit', 'Pat');
		expect(saved.ok).toBe(true);
		if (!saved.ok) return;
		expect((await publish(env.DB, saved.doc.id, 'Pat', 'Edit')).ok).toBe(true);

		const t = (await getUsualOrders(env.DB)).Traditional;
		const first = t.sections[0];
		expect(first.title).toBe(firstSection);
		expect(first.items[0]).toMatchObject({ id: '0', title: 'Quiet start' });
		expect(first.items.some((i) => i.id === '1')).toBe(false);
		const added = first.items.find((i) => i.title === 'Moment of quiet');
		expect(added).toBeDefined();
		expect(added!.id).toBe('brand-new');
		expect(added!.id).not.toMatch(/^\d+$/);
		expect(added!.cues.sound).toBe('Hold the room mics');
		// Items with the same part sit in one section.
		const titles = t.sections.map((s) => s.title);
		expect(new Set(titles).size).toBe(titles.length);
		// The other service is untouched.
		expect((await getUsualOrders(env.DB)).Contemporary).toEqual(defaultOrders().Contemporary);
	});

	it('falls back to the code order when the published meta is not usable', async () => {
		const made = await createDocument(
			env.DB,
			{
				kind: ORDER_KIND,
				slug: orderSlug('Traditional'),
				title: 'Usual order: Traditional',
				meta: { items: [] }
			},
			'Pat'
		);
		expect(made.ok).toBe(true);
		if (!made.ok) return;
		expect((await publish(env.DB, made.doc.id, 'Pat')).ok).toBe(true);
		expect((await getUsualOrders(env.DB)).Traditional).toEqual(defaultOrders().Traditional);
	});
});

describe('ids stay permanent', () => {
	it('keeps an id posted again and replaces a made-up number', async () => {
		const rows = await startRows();
		const first = await saveOrder(env.DB, 'Traditional', rows, 'First', 'Pat');
		expect(first.ok).toBe(true);
		const again = await startRows();
		again[0].title = 'Renamed';
		again.push({ id: '99', section: again[0].section, title: 'Odd one', kind: 'talk' });
		const r = await saveOrder(env.DB, 'Traditional', again, 'Second', 'Pat');
		expect(r.ok).toBe(true);
		const meta = metaOfDoc('Traditional', await getOrderDoc(env.DB, 'Traditional'));
		expect(meta.items[0].id).toBe('0');
		const odd = meta.items.find((i) => i.title === 'Odd one')!;
		expect(odd.id).not.toBe('99');
		expect(odd.id).toMatch(/^[A-Za-z0-9-]+$/);
		expect(odd.id).not.toMatch(/^\d+$/);
	});
});

describe('the editor screen', () => {
	it('refuses a plain volunteer and church staff, on load and save', async () => {
		for (const roles of [[], ['viewer']] as AnyRole[][]) {
			for (const fn of [
				() => call(screen.load, { locals: locals(roles) }),
				() =>
					call(screen.actions.save, {
						locals: locals(roles),
						request: form({ rows: '[]', note: 'x' })
					})
			]) {
				try {
					await fn();
					expect.unreachable();
				} catch (e) {
					expect(isHttpError(e) && e.status).toBe(403);
				}
			}
		}
	});

	it('lets a worship leader, editor and coordinator open it, and 404s an unknown slug', async () => {
		for (const roles of [['worshipLead'], ['editor'], ['coordinator']] as AnyRole[][]) {
			const d = await call(screen.load, { locals: locals(roles) });
			expect(d.service).toBe('Traditional');
			expect(d.rows.length).toBeGreaterThan(0);
		}
		try {
			await call(screen.load, { locals: locals(['coordinator']), params: { slug: 'nope' } });
			expect.unreachable();
		} catch (e) {
			expect(isHttpError(e) && e.status).toBe(404);
		}
	});

	it('saves a draft, then publishes with publish=1', async () => {
		const rows = await startRows();
		const draft = await call(screen.actions.save, {
			locals: locals(['coordinator']),
			request: form({ rows: JSON.stringify(rows), note: 'Draft', baseUpdatedAt: '' })
		});
		expect(draft.message).toMatch(/Saved as a draft/);
		expect((await getBySlug(env.DB, ORDER_KIND, 'traditional'))!.status).toBe('draft');
		rows[0].title = 'Quiet start';
		const doc = (await getBySlug(env.DB, ORDER_KIND, 'traditional'))!;
		const live = await call(screen.actions.save, {
			locals: locals(['worshipLead']),
			request: form({
				rows: JSON.stringify(rows),
				note: 'Live',
				publish: '1',
				baseUpdatedAt: doc.updatedAt
			})
		});
		expect(live.message).toMatch(/^Published\./);
		expect((await getUsualOrders(env.DB)).Traditional.sections[0].items[0].title).toBe(
			'Quiet start'
		);
	});

	it('wants a note, and sends problems back by item id', async () => {
		const rows = await startRows();
		const noNote = await call(screen.actions.save, {
			locals: locals(['coordinator']),
			request: form({ rows: JSON.stringify(rows), note: '  ' })
		});
		expect(noNote.status).toBe(400);
		expect(noNote.data.field).toBe('note');

		rows[0].title = '';
		const bad = await call(screen.actions.save, {
			locals: locals(['coordinator']),
			request: form({ rows: JSON.stringify(rows), note: 'Oops' })
		});
		expect(bad.status).toBe(400);
		expect(bad.data.problems[rows[0].id].title).toBeTruthy();
		expect(bad.data.rows).toHaveLength(rows.length);
		expect(await getOrderDoc(env.DB, 'Traditional')).toBeNull();
	});
});
