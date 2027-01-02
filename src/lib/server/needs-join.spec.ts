// One Needs you list for AV and Creative (2026-12-19): nobody sees or settles more than they did on
// the two pages. Each kind of person opens /admin over the real migrations; the Creative half is
// absent from the page data of an AV leader, the AV half of a Creative leader, and every action is
// answered by the desk the record belongs to. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { OTHER_DESK } from './admin-route';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const needs = await import('../../routes/(admin)/admin/+page.server.js');
const old = await import('../../routes/(admin)/admin/creative/+page.server.js');

const avLead = rolesOf('coordinator');
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const admin = rolesOf('admin');
const member = rolesOf('volunteer');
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
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const open = (roles: AnyRole[], path = '/admin', load: any = needs.load) =>
	load({ url: url(path), locals: locals(roles), depends: () => {}, params: {} });
const act = (name: string, roles: AnyRole[], o: Record<string, string>) => {
	const body = new FormData();
	for (const [k, v] of Object.entries(o)) body.set(k, v);
	const request = new Request(url('/admin'), { method: 'POST', body });
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	return (needs.actions as any)[name]({ request, locals: locals(roles), url: url('/admin') });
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

const signUp = (name: string, job: string) =>
	env.DB.prepare(
		`INSERT INTO enquiries (created_at, name, contact, job, jobs, ip_hash) VALUES (?, ?, 'x@example.org', ?, ?, 'h')`
	)
		.bind(new Date().toISOString(), name, job, JSON.stringify([job]))
		.run();

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
	await signUp('Sound Sam', 'sound');
	await signUp('Photo Jordan', 'photo');
});
const names = (l: { name: string }[]) => l.map((e) => e.name);

describe('Needs you, one list', () => {
	it('an AV leader gets the AV rows and nothing of Creative', async () => {
		const d = await open(avLead);
		expect(d.leadsAv).toBe(true);
		expect(d.creative).toBeNull();
		expect(names(d.enquiries)).toEqual(['Sound Sam']);
		expect(JSON.stringify(d)).not.toContain('Photo Jordan');
	});

	it('a Creative leader gets the Creative rows and nothing of AV', async () => {
		const d = await open(creativeLead);
		expect(d.leadsAv).toBe(false);
		expect(names(d.creative.enquiries)).toEqual(['Photo Jordan']);
		expect(d.enquiries).toEqual([]);
		expect(d.weeks).toEqual([]);
		expect(d.signIns).toEqual([]);
		expect(JSON.stringify(d)).not.toContain('Sound Sam');
		expect([d.canEdit, d.canApprove]).toEqual([false, false]);
		expect([d.creative.canEdit, d.creative.canApprove]).toEqual([true, true]);
	});

	it('an admin gets both; a pastor reads both and may change neither', async () => {
		const a = await open(admin);
		expect([a.canEdit, a.creative.canEdit]).toEqual([true, true]);
		const p = await open(pastor);
		expect(names(p.enquiries)).toEqual(['Sound Sam']);
		expect(names(p.creative.enquiries)).toEqual(['Photo Jordan']);
		expect([p.canEdit, p.canApprove, p.creative.canEdit, p.creative.canApprove]).toEqual([
			false,
			false,
			false,
			false
		]);
	});

	it('everyone else lands where they did', async () => {
		expect(await outcome(() => open(worshipLead))).toBe('303 /worship-team');
		expect(await outcome(() => open(staff))).toBe('303 /admin/staff');
		expect(await outcome(() => open(editor))).toBe('303 /admin/wiki');
		expect(await outcome(() => open(member))).toBe(403);
	});

	it('the old address forwards with its reason kept, for everyone', async () => {
		const to = (p: string) => outcome(() => open(creativeLead, p, old.load));
		expect(await to('/admin/creative')).toBe('308 /admin');
		expect(await to('/admin/creative?shut=schedule')).toBe('308 /admin?shut=schedule');
	});
});

describe('one set of actions', () => {
	const ask = (slot: string) => ({ id: 's-none', slot, person: 'Sam Lee' });
	it('a job is settled by its own desk: the other desk is refused', async () => {
		for (const name of ['ask', 'askInTurn']) {
			// 403/404: refused before anything is written. 409/400: allowed, but there is no such service.
			expect([403, 404], name).toContain(
				await outcome(() => act(name, creativeLead, ask('contSound')))
			);
			expect([403, 404], name).toContain(await outcome(() => act(name, avLead, ask('photo'))));
			expect([403, 404], name).not.toContain(
				await outcome(() => act(name, creativeLead, ask('photo')))
			);
			expect([403, 404], name).not.toContain(await outcome(() => act(name, admin, ask('photo'))));
			expect([403, 404], name).not.toContain(
				await outcome(() => act(name, avLead, ask('contSound')))
			);
		}
	});

	it('filling a job at once is refused to the other desk', async () => {
		const refusal = async (roles: AnyRole[], slot: string) => {
			try {
				return ((await act('fillNow', roles, ask(slot))) as { data?: { message?: string } })?.data
					?.message;
			} catch (e) {
				return (e as { status: number }).status;
			}
		};
		expect([403, 404, OTHER_DESK]).toContain(await refusal(creativeLead, 'contSound'));
		expect([403, 404, OTHER_DESK]).toContain(await refusal(avLead, 'photo'));
		// Their own job gets past the desk: the service in the test does not exist, and it says so.
		for (const own of [
			await refusal(creativeLead, 'photo'),
			await refusal(avLead, 'contSound'),
			await refusal(admin, 'photo')
		]) {
			expect(typeof own).toBe('string');
			expect(own).not.toBe(OTHER_DESK);
		}
	});

	it('a swap is approved by the leader of its jobs', async () => {
		const swap = (id: string, slot: string) =>
			env.DB.prepare(
				`INSERT INTO swaps (id, person, service_id, slot, taker, status, created_at, expires_at, want_service_id, want_slot) VALUES (?, 'Sam', 's', ?, 'Jordan', 'agreed', ?, ?, 'w', ?)`
			)
				.bind(id, slot, '2026-11-01', '2099-01-01', slot)
				.run();
		await swap('photo-swap', 'photo');
		await swap('sound-swap', 'contSound');
		for (const name of ['approveSwap', 'refuseSwap', 'reopenSwap']) {
			expect([403, 404], name).toContain(
				await outcome(() => act(name, avLead, { swap: 'photo-swap' }))
			);
			expect([403, 404], name).toContain(
				await outcome(() => act(name, creativeLead, { swap: 'sound-swap' }))
			);
		}
		expect([403, 404]).not.toContain(
			await outcome(() => act('refuseSwap', creativeLead, { swap: 'photo-swap' }))
		);
		expect([403, 404]).not.toContain(
			await outcome(() => act('refuseSwap', avLead, { swap: 'sound-swap' }))
		);
	});

	it('a Creative leader answers Photo sign-ups only; a member and a worship leader none', async () => {
		const id = async (name: string) =>
			String(
				(await env.DB.prepare('SELECT id FROM enquiries WHERE name = ?')
					.bind(name)
					.first<{ id: number }>())!.id
			);
		const sound = await id('Sound Sam');
		const photo = await id('Photo Jordan');
		expect(await outcome(() => act('enquiryDone', creativeLead, { id: sound }))).toBe(404);
		expect(await outcome(() => act('enquiryDone', creativeLead, { id: photo }))).toBe('ok');
		expect(await outcome(() => act('enquiryDone', avLead, { id: sound }))).toBe('ok');
		const nobody = [member, worshipLead, pastor, rolesOf('volunteer', ['pastor'])];
		for (const who of nobody)
			expect([403, 404]).toContain(await outcome(() => act('enquiryBack', who, { id: photo })));
		// A pastor who leads Creative answers Creative's: reading AV's as well takes nothing away.
		const both = rolesOf('volunteer', ['pastor'], ['creative:member', 'creative:lead']);
		expect(await outcome(() => act('enquiryBack', both, { id: photo }))).toBe('ok');
		expect(await outcome(() => act('enquiryBack', both, { id: sound }))).toBe(404);
	});
});
