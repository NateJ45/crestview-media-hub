// The two doors behind the frame's side panels (/my/panel/todos, /my/panel/chat), over the real
// migrations (node:sqlite) and the fixture rota: each checks the same capability as its page, and
// the to-dos are the viewer's own and the free ones, never another person's.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS } from '#lib/hub-settings.js';
import type { Snapshot } from '#lib/rota-types.js';
import { upsertSnapshot } from './db';
import { saveHubSettings } from './hub-settings';
import { memoryD1 } from './d1-sqlite.testutil';
import { personKey } from './person-key';
import { createTodo } from './todos';

// The adapter's `cloudflare:workers` reads its env from this global when a route loads.
const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const todos = await import('../../routes/(team)/my/panel/todos/+server.js');
const chat = await import('../../routes/(team)/my/panel/chat/+server.js');

const locals = (rota: string, roles: AnyRole[]): App.Locals => ({
	user: { id: `u-${rota}`, email: `${rota.toLowerCase()}@example.com`, name: rota },
	rota,
	role: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
/* eslint-disable @typescript-eslint/no-explicit-any */
const get = async (fn: any, who: App.Locals) => {
	try {
		const res = (await fn({ locals: who, url: new URL('https://hub.example/my') })) as Response;
		return {
			status: res.status,
			cache: res.headers.get('cache-control'),
			body: (await res.json()) as any
		};
	} catch (e) {
		return { status: isHttpError(e) ? e.status : 0, cache: null, body: null };
	}
};
/* eslint-enable @typescript-eslint/no-explicit-any */
const add = (title: string, to: string | null) =>
	createTodo(env.DB, { title, note: '', kind: 'other', due: '' }, to, 'Sam');

const sam = locals('Sam', ['volunteer', 'av:member']);
const pat = locals('Pat', ['volunteer', 'av:member']);

beforeEach(async () => {
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
});

describe('GET /my/panel/todos', () => {
	it('gives your own and the free ones, never what another person holds', async () => {
		await add('Coil the cables', personKey(sam));
		await add('Charge the batteries', personKey(pat));
		for (let i = 0; i < 10; i++) await add(`Free ${i}`, null);
		const r = await get(todos.GET, sam);
		expect(r.status).toBe(200);
		expect(r.cache).toContain('private');
		expect(r.body.mine.map((t: { title: string }) => t.title)).toEqual(['Coil the cables']);
		expect(r.body.open).toHaveLength(8);
		expect(r.body.moreOpen).toBe(2);
		expect(JSON.stringify(r.body)).not.toContain('Charge the batteries');
	});
	it('is refused to someone who may not read to-dos', async () => {
		expect((await get(todos.GET, locals('Jordan', ['guest']))).status).toBe(403);
	});
});

describe('GET /my/panel/chat', () => {
	it('is refused to someone who may not read chat', async () => {
		expect((await get(chat.GET, locals('Jordan', ['guest']))).status).toBe(403);
	});
	it('is not there while chat is closed', async () => {
		expect((await get(chat.GET, sam)).status).toBe(404);
	});
	it('lists names and unread numbers only', async () => {
		await saveHubSettings(env.DB, { ...HUB_SETTINGS_DEFAULTS, teamChat: true }, 'test', 'Sam');
		const r = await get(chat.GET, sam);
		expect(r.status).toBe(200);
		expect(r.body.rooms.length).toBeGreaterThan(0);
		for (const room of r.body.rooms)
			expect(Object.keys(room).sort()).toEqual(['dm', 'id', 'label', 'unread']);
	});
});
