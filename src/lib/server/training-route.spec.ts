// Team training is the leaders' view of /my/learn/team (step 11, part 3; it was /admin/training and
// /admin/training/assigned). Each kind of person opens the page over the real migrations: the board,
// the levels and the courses grid come with `rota.read` (the pastor reads them), assigned learning
// only with `learning.assign`, every action refuses whoever lacks its capability, and each old
// address forwards with its query and still holds its actions for a tab left open on the old build.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { assignedForward, trainingForward } from '#lib/leader-forwards.js';
import { leadsTraining } from '#lib/team.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const page = await import('../../routes/(team)/my/learn/team/+page.server.js');
const oldTraining = await import('../../routes/(admin)/admin/training/+page.server.js');
const oldAssigned = await import('../../routes/(admin)/admin/training/assigned/+page.server.js');
const route = await import('./training-route.js');

const avLead = rolesOf('coordinator');
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const admin = rolesOf('admin');
const member = rolesOf('volunteer', [], ['av:member']);
const pastor: AnyRole[] = ['guest', 'pastor'];
const staff: AnyRole[] = ['guest', 'viewer'];
const editor: AnyRole[] = ['guest', 'editor'];

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat Kim' },
	rota: 'Pat Kim',
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: roles.includes('volunteer')
				? 'volunteer'
				: 'guest',
	roles,
	shared: false,
	onRota: roles.includes('volunteer')
});
const url = (path: string) => new URL(`https://hub.example${path}`);
const TEAM = '/my/learn/team';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const open = (roles: AnyRole[], path = TEAM, load: any = page.load): Promise<any> =>
	load({
		url: url(path),
		locals: locals(roles),
		depends: () => {},
		untrack: <T>(fn: () => T) => fn(),
		params: {}
	});
const act = (
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	actions: any,
	name: string,
	roles: AnyRole[],
	o: Record<string, string> = {}
) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(o)) body.set(k, v);
	const request = new Request(url(TEAM), { method: 'POST', body });
	return actions[name]({ request, locals: locals(roles), url: url(TEAM) });
};
async function outcome(p: () => unknown): Promise<unknown> {
	try {
		const r = (await p()) as { status?: number } | undefined;
		return typeof r?.status === 'number' ? r.status : 'ok';
	} catch (e) {
		if (isRedirect(e)) return `${e.status} ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}
/** True when the answer is a refusal: a redirect away, or a 403/401, never a result. */
const refused = (o: unknown) =>
	typeof o === 'string' ? o.startsWith('30') : o === 403 || o === 401;

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
});

describe('what each kind of person is given', () => {
	it('an AV lead and an admin have the board, the levels and assigned learning', async () => {
		for (const roles of [avLead, admin]) {
			const d = await open(roles);
			expect(d.parts).toMatchObject({ read: true, edit: true, assign: true });
			expect(d.board.training.length).toBeGreaterThan(0);
			expect(d.board.choices.length).toBeGreaterThan(0);
			expect(d.assigned).not.toBeNull();
			expect(d.things).not.toBeNull();
			expect(typeof d.today).toBe('string');
		}
	});

	it('the pastor reads the board and the levels, and has no assigned learning and no edit', async () => {
		const d = await open(pastor);
		expect(d.parts).toMatchObject({ read: true, edit: false, assign: false });
		expect(d.board.training.length).toBeGreaterThan(0);
		expect(d.assigned).toBeNull();
		expect(d.things).toBeNull();
	});

	it('a plain member, a lead of another team, church staff and an editor are refused as before', async () => {
		for (const roles of [member, worshipLead, creativeLead, staff, editor]) {
			expect(refused(await outcome(() => open(roles))), String(roles)).toBe(true);
		}
	});

	it('the courses grid is read only when the address asks for it, and only for rota.read', async () => {
		expect((await open(avLead)).grid).toBeNull();
		expect((await open(avLead, `${TEAM}?view=board&job=sound`)).grid).toBeNull();
		for (const roles of [avLead, admin, pastor]) {
			const g = (await open(roles, `${TEAM}?view=passed`)).grid;
			expect(Array.isArray(g.courses)).toBe(true);
			expect(Array.isArray(g.rows)).toBe(true);
		}
	});

	it('the Team training tab is offered to whoever may open the page', () => {
		expect(leadsTraining(avLead)).toBe(true);
		expect(leadsTraining(admin)).toBe(true);
		expect(leadsTraining(pastor)).toBe(true);
		expect(leadsTraining(member)).toBe(false);
		expect(leadsTraining(worshipLead)).toBe(false);
		expect(leadsTraining(staff)).toBe(false);
	});
});

describe('every action refuses whoever lacks its capability', () => {
	const names = ['training', 'board', 'give', 'end'];
	const form: Record<string, Record<string, string>> = {
		training: { name: 'Sam', job: 'sound', value: 'Trained', expected: '' },
		board: { name: 'Sam', job: 'sound', to: 'trained', sunday: '2026-12-13' },
		give: { kind: 'course', ref: 'x', to: 'Sam' },
		end: { id: 'nothing' }
	};

	it('the page answers all four', () => {
		for (const n of names)
			expect(typeof (page.actions as Record<string, unknown>)[n], n).toBe('function');
	});

	it('a member, the pastor, church staff and a lead of another team are refused', async () => {
		for (const n of names) {
			for (const roles of [member, pastor, staff, worshipLead, creativeLead]) {
				const o = await outcome(() => act(page.actions, n, roles, form[n]));
				expect(refused(o), `${n} as ${roles}: ${String(o)}`).toBe(true);
			}
		}
	});

	it('a lead is let through every one (an unknown person or thing fails, it is not a refusal)', async () => {
		for (const n of names) {
			for (const roles of [avLead, admin]) {
				const o = await outcome(() => act(page.actions, n, roles, form[n]));
				expect(refused(o), `${n} as ${roles}: ${String(o)}`).toBe(false);
			}
		}
	});

	it('the board action refuses Photo and Video here (they are signed off on the Creative desk)', async () => {
		const o = await outcome(() =>
			act(page.actions, 'board', avLead, { ...form.board, job: 'photo' })
		);
		expect(o).toBe(403);
	});
});

describe('the old addresses', () => {
	it('/admin/training still checks rota.read, then forwards with its query', async () => {
		expect(refused(await outcome(() => open(member, '/admin/training', oldTraining.load)))).toBe(
			true
		);
		for (const roles of [avLead, admin, pastor]) {
			expect(await outcome(() => open(roles, '/admin/training', oldTraining.load))).toBe(
				`308 ${TEAM}?view=levels`
			);
		}
		expect(
			await outcome(() => open(avLead, '/admin/training?view=board&job=sound', oldTraining.load))
		).toBe(`308 ${TEAM}?view=board&job=sound`);
	});

	it('/admin/training/assigned still checks learning.assign, then forwards with give=', async () => {
		for (const roles of [member, pastor, worshipLead]) {
			expect(
				refused(await outcome(() => open(roles, '/admin/training/assigned', oldAssigned.load)))
			).toBe(true);
		}
		expect(
			await outcome(() =>
				open(avLead, '/admin/training/assigned?give=course%3Aintro', oldAssigned.load)
			)
		).toBe(`308 ${TEAM}?view=assigned&give=course%3Aintro`);
	});

	it('they still export their actions, the very ones the new page answers', () => {
		expect(oldTraining.actions).toMatchObject({
			training: route.trainingActions.training,
			board: route.trainingActions.board
		});
		expect(oldAssigned.actions).toMatchObject({
			give: route.assignedActions.give,
			end: route.assignedActions.end
		});
		expect(Object.keys(oldTraining.actions).sort()).toEqual(['board', 'training']);
		expect(Object.keys(oldAssigned.actions).sort()).toEqual(['end', 'give']);
	});

	it('an old tab posting to the old address is refused the same way', async () => {
		const o = await outcome(() => act(oldTraining.actions, 'board', pastor, {}));
		expect(refused(o)).toBe(true);
		const g = await outcome(() => act(oldAssigned.actions, 'give', pastor, {}));
		expect(refused(g)).toBe(true);
	});
});

describe('the forwards', () => {
	const f = (path: string) => trainingForward(url(path));
	it('the table was the default and is Levels; the board keeps its job', () => {
		expect(f('/admin/training')).toBe(`${TEAM}?view=levels`);
		expect(f('/admin/training?view=table')).toBe(`${TEAM}?view=levels`);
		expect(f('/admin/training?view=board')).toBe(`${TEAM}?view=board`);
		expect(f('/admin/training?view=board&job=pro')).toBe(`${TEAM}?view=board&job=pro`);
		expect(f('/admin/training?job=pro&view=board')).toBe(`${TEAM}?view=board&job=pro`);
	});
	it('courses is now passed, and unknown words and form-action keys are handled', () => {
		expect(f('/admin/training?view=courses')).toBe(`${TEAM}?view=passed`);
		expect(f('/admin/training?view=cards')).toBe(`${TEAM}?view=levels`);
		expect(f('/admin/training?/training=&view=board')).toBe(`${TEAM}?view=board`);
	});
	it('assigned keeps give= and every other word', () => {
		const a = (p: string) => assignedForward(url(p));
		expect(a('/admin/training/assigned')).toBe(`${TEAM}?view=assigned`);
		expect(a('/admin/training/assigned?give=guide%3Afoo')).toBe(
			`${TEAM}?view=assigned&give=guide%3Afoo`
		);
		expect(a('/admin/training/assigned?x=1&/give=')).toBe(`${TEAM}?view=assigned&x=1`);
	});
});
