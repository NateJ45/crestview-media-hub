// "Next shoots" on My Schedule: the next three shoots to come, for the Creative team only, left out
// when the person already holds a spot, and a Creative leader gets "Post a shoot". Placeholder names.
import { beforeEach, describe, expect, it } from 'vitest';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const { homeNextShoots } = await import('./home-next-shoots');
const { claimShoot, createShoot } = await import('./shoots');

const TODAY = '2026-12-19';
const WHO: Record<string, AnyRole[]> = {
	avOnly: rolesOf('volunteer', [], ['av:member']),
	avLeader: rolesOf('coordinator'),
	pastor: rolesOf('volunteer', ['pastor']),
	member: rolesOf('volunteer', [], ['creative:member']),
	lead: rolesOf('volunteer', [], ['creative:member', 'creative:lead']),
	admin: rolesOf('admin')
};
const base = {
	start: '10:00',
	endTime: '',
	place: 'Hall',
	kind: 'photo',
	needs: '2',
	brief: '',
	situations: '',
	uploadBy: '',
	albumUrl: ''
};
const make = async (title: string, date: string) => {
	const r = await createShoot(env.DB as never, { ...base, title, date }, 'Pat');
	if (!r.ok) throw new Error('seed');
	return r.shoot.id;
};

beforeEach(() => {
	env.DB = memoryD1();
});

describe('Next shoots on My Schedule', () => {
	it('is for the Creative team only', async () => {
		await make('Choir night', '2026-12-20');
		for (const who of ['avOnly', 'avLeader', 'pastor'])
			expect(await homeNextShoots(env.DB as never, 'Sam', WHO[who], TODAY), who).toBeNull();
		for (const who of ['member', 'lead', 'admin'])
			expect((await homeNextShoots(env.DB as never, 'Sam', WHO[who], TODAY), who)).not.toBeNull();
		// A guardian looking at a child's hub gets none.
		expect(await homeNextShoots(env.DB as never, 'Sam', WHO.member, TODAY, true)).toBeNull();
	});

	it('lists the next three to come, soonest first, with the day, place and spots', async () => {
		await make('Fourth', '2027-01-30');
		await make('Past', '2026-12-01');
		await make('Third', '2027-01-10');
		await make('First', '2026-12-20');
		await make('Second', '2026-12-27');
		const r = (await homeNextShoots(env.DB as never, 'Sam', WHO.member, TODAY))!;
		expect(r.items.map((s) => s.title)).toEqual(['First', 'Second', 'Third']);
		expect(r.items[0]).toMatchObject({ date: '2026-12-20', place: 'Hall', spots: '2 spots left' });
		expect(r.canPost).toBe(false);
	});

	it('leaves out a shoot the person already has a spot on', async () => {
		const mine = await make('Mine', '2026-12-20');
		await make('Other', '2026-12-27');
		await claimShoot(env.DB as never, mine, 'Sam', 'photo', TODAY);
		const r = (await homeNextShoots(env.DB as never, 'Sam', WHO.member, TODAY))!;
		expect(r.items.map((s) => s.title)).toEqual(['Other']);
		const other = (await homeNextShoots(env.DB as never, 'Pat', WHO.member, TODAY))!;
		expect(other.items.map((s) => s.title)).toEqual(['Mine', 'Other']);
	});

	it('gives a Creative leader the button even with nothing to show, and nobody else', async () => {
		for (const who of ['lead', 'admin']) {
			const r = (await homeNextShoots(env.DB as never, 'Sam', WHO[who], TODAY))!;
			expect(r, who).toEqual({ items: [], canPost: true });
		}
		const r = (await homeNextShoots(env.DB as never, 'Sam', WHO.member, TODAY))!;
		expect(r).toEqual({ items: [], canPost: false });
	});

	it('skips archived shoots', async () => {
		const id = await make('Gone', '2026-12-20');
		const { setShootStatus } = await import('./shoots');
		await setShootStatus(env.DB as never, id, 'archived', 'Pat');
		const r = (await homeNextShoots(env.DB as never, 'Sam', WHO.member, TODAY))!;
		expect(r.items).toEqual([]);
	});
});
