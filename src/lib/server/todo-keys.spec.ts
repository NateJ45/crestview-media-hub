// To-dos are keyed by personKey (flow audit round 2): a rota name for a Roster person, so no
// stored row changes owner, and `guest:<sign-in id>` for the Creative and Worship teams off the
// Roster, who can now hold them. Over the real migrations and the fixture rota. Placeholders only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { rolesOf } from '#lib/capabilities.js';
import type { TeamRole } from '#lib/teams.js';
import { todoViews } from '#lib/todos.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';
import { isEligible } from './access';
import { listPeople } from './db';
import { guestMayOpen } from './guest-pages';
import { personKey } from './person-key';
import { accessByEmail } from './sign-in-access';
import { createTodo, listTodos, setDone } from './todos';
import { SHOOT_KINDS } from '#lib/shoots.js';
import { claimShoot, createShoot } from './shoots';
import { runShootReminders } from './shoot-reminders';
import { forYou } from './for-you';

const env: { DB: ReturnType<typeof memoryD1>; BETTER_AUTH_SECRET: string } = {
	DB: null as never,
	BETTER_AUTH_SECRET: 'test-secret'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
// After the platform global is set: these import `cloudflare:workers`, which reads it once.
const page = await import('../../routes/(team)/my/todos/+page.server.js');

const NOW = new Date('2026-12-11T15:00:00Z');
const TODAY = '2026-12-11';
const url = (path = '/my/todos') => new URL(`https://hub.example${path}`);
/** Off the Roster: the name is only what an admin typed, here a Roster person's. */
const guest = (team: TeamRole[] = ['creative:member'], name = 'Pat'): App.Locals => ({
	user: { id: 'u-wren', email: 'wren@example.org', name },
	rota: name,
	role: 'guest',
	roles: rolesOf('guest', [], team),
	shared: false,
	onRota: false
});
const leader = (): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: 'admin',
	roles: rolesOf('admin'),
	shared: false,
	onRota: true
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, locals: App.Locals, fields: Record<string, string> = {}, at = url()) => {
	const form = new FormData();
	for (const [k, v] of Object.entries(fields)) form.set(k, v);
	return fn({
		locals,
		url: at,
		depends: () => {},
		request: new Request(at, { method: 'POST', body: form })
	});
};
const todo = (title: string, assignee: string | null) =>
	createTodo(env.DB, { title, note: '', kind: 'other', due: '' }, assignee, 'Jordan');

beforeEach(async () => {
	vi.useFakeTimers({ toFake: ['Date'] });
	vi.setSystemTime(NOW);
	env.DB = memoryD1();
	await seedRota(env.DB, fixture as unknown as Snapshot);
	env.DB.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt)
			 VALUES ('u-wren', 'Wren Example', 'wren@example.org', 1, '2026-11-01', '2026-11-01')`
		)
		.run();
	env.DB.raw
		.prepare(
			`INSERT INTO team_members (subject, kind, team, level, granted_by, granted_at, name)
			 VALUES ('wren@example.org', 'email', 'creative', 'member', 'test', '2026-11-01', 'Wren Example')`
		)
		.run();
});
afterEach(() => vi.useRealTimers());

describe('no to-do changes owner', () => {
	it('every On rota person is still keyed by the rota name their rows carry', async () => {
		const people = (await listPeople(env.DB)).filter((p) => isEligible(p) && p.email);
		expect(people.length).toBeGreaterThan(5);
		for (const p of people) {
			await todo(`Open for ${p.rota}`, p.rota);
			const done = await todo(`Done by ${p.rota}`, p.rota);
			if (done.ok) await setDone(env.DB, done.todo.id, p.rota, true, false);
		}
		await todo('Anyone', null);
		const all = await listTodos(env.DB);
		for (const p of people) {
			const access = await accessByEmail(env.DB, p.email, '');
			const key = personKey({ role: access!.role, rota: access!.name, user: { id: 'x' } });
			expect(key, p.rota).toBe(p.rota);
			const mine = todoViews(all, key, TODAY).mine.map((t) => t.title);
			expect(mine).toEqual([`Open for ${p.rota}`]);
		}
	});
});

describe('the Creative and Worship teams off the Roster', () => {
	it('open the page, and never see a Roster namesake’s to-dos as their own', async () => {
		for (const team of ['creative:member', 'creative:lead', 'worship:member', 'worship:lead'])
			expect(guestMayOpen('/my/todos', guest([team as TeamRole]).roles, false), team).toBe(true);
		await todo('Pat’s own', 'Pat');
		const seen = await call(page.load, guest());
		expect(seen.mine).toEqual([]);
		expect(seen.everyone.map((t: { mine: boolean }) => t.mine)).toEqual([false]);
	});

	it('add, tick and give back their own, stored under their sign-in key', async () => {
		await call(page.actions.add, guest(), { title: 'Charge the camera', kind: 'other', who: 'me' });
		const [t] = await listTodos(env.DB);
		expect(t.assignee).toBe('guest:u-wren');
		const mine = (await call(page.load, guest())).mine;
		expect(mine.map((m: { who: string }) => m.who)).toEqual(['Wren']);
		await call(page.actions.done, guest(), {}, url(`/my/todos?id=${t.id}`));
		expect((await listTodos(env.DB))[0]).toMatchObject({ status: 'done', doneBy: 'guest:u-wren' });
	});

	it('cannot tick someone else’s, or hand one to a person', async () => {
		const r = await todo('Pat’s own', 'Pat');
		if (!r.ok) throw new Error('no to-do');
		const no = await call(page.actions.done, guest(), {}, url(`/my/todos?id=${r.todo.id}`));
		expect(no.status).toBe(400);
		const pick = await call(page.actions.add, guest(), {
			title: 'For them',
			kind: 'other',
			who: '0123456789abcdef0123'
		});
		expect(pick.status).toBe(400);
	});

	it('a leader can give them one, and nothing sent to the browser carries the key', async () => {
		const before = await call(page.load, leader());
		const pick = before.picks.find((p: { label: string }) => p.label === 'Wren');
		expect(pick).toBeTruthy();
		await call(page.actions.add, leader(), {
			title: 'Shoot the choir',
			kind: 'creative',
			who: pick.value
		});
		expect((await listTodos(env.DB))[0].assignee).toBe('guest:u-wren');
		const after = await call(page.load, leader());
		expect(after.keyOf[after.everyone[0].id]).toBe(pick.value);
		expect(JSON.stringify(after)).not.toContain('u-wren');
		expect(JSON.stringify(after)).not.toContain('wren@');
	});

	it('For you carries their own shoot reminder', async () => {
		const made = await createShoot(
			env.DB,
			{ title: 'Choir photos', date: TODAY, start: '18:00', kind: SHOOT_KINDS[0], needs: '2' },
			'Pat'
		);
		expect(made.ok).toBe(true);
		const id = (made as { ok: true; shoot: { id: string } }).shoot.id;
		await claimShoot(env.DB, id, 'guest:u-wren', null, TODAY);
		// The "starts soon" step opens 90 minutes before the 18:00 start (church time).
		const later = new Date('2026-12-11T22:00:00Z');
		expect(await runShootReminders(env.DB, later)).toBeGreaterThan(0);
		const list = await forYou(env.DB, {
			rota: 'Pat',
			key: 'guest:u-wren',
			roles: guest().roles,
			today: TODAY,
			now: later.toISOString()
		});
		expect(list.items.some((i) => i.kind === 'shoot-reminder')).toBe(true);
	});
});
