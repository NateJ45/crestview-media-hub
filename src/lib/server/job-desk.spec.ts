// Who is given a job's panel on People (GET /my/team/job), and that it holds only their own team:
// a leader of the job's team or an admin, never a member, and the same "not found" for a job of
// another team as for one that does not exist. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import type { JobDesk } from '#lib/job-desk.js';
import { levelPost } from '#lib/person-edit.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(team)/my/team/job/+server.js');

const avLead = rolesOf('coordinator');
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const member = rolesOf('volunteer', [], ['av:member']);

async function ask(roles: AnyRole[], job: string): Promise<JobDesk | number> {
	const url = new URL(`https://hub.example/my/team/job?job=${encodeURIComponent(job)}`);
	const locals = {
		user: { id: 'u', email: 'pat@example.org', name: 'Pat Kim' },
		rota: 'Pat',
		role: 'volunteer',
		roles
	};
	try {
		const r: Response = await route.GET({ url, locals } as never);
		return (await r.json()) as JobDesk;
	} catch (e) {
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
});

describe("a job's panel", () => {
	it('is refused to a member and to a leader of neither rota', async () => {
		for (const roles of [member, worshipLead]) expect(await ask(roles, 'camera')).toBe(403);
	});

	it('gives an AV leader an AV job, its people and the right to change it', async () => {
		const desk = (await ask(avLead, 'camera')) as JobDesk;
		expect(desk.job).toMatchObject({ key: 'camera', team: 'av', first: true });
		expect(desk.via).toBe('av');
		expect(desk.mayEdit).toBe(true);
		expect(desk.people.length).toBeGreaterThan(0);
		// A name and a mark each: nothing else about a person is sent.
		for (const p of desk.people)
			expect(Object.keys(p).sort()).toEqual(['full', 'mark', 'name', 'rota']);
		expect(JSON.stringify(desk)).not.toContain('@');
	});

	it("says another team's job is not found, as it does for one nobody has", async () => {
		expect(await ask(avLead, 'photo')).toBe(404);
		expect(await ask(creativeLead, 'camera')).toBe(404);
		expect(await ask(rolesOf('admin'), 'no-such-job')).toBe(404);
		expect(await ask(rolesOf('admin'), '')).toBe(404);
	});

	it('gives a Creative leader Photo and Video', async () => {
		const desk = (await ask(creativeLead, 'photo')) as JobDesk;
		expect(desk.via).toBe('creative');
		expect(desk.job.team).toBe('creative');
	});
});

describe('where a level is saved', () => {
	const who = { rota: 'Jordan', full: 'Jordan Example' };
	it('goes to the action that team always used, with the mark it was read as', () => {
		expect(levelPost('av', { job: 'camera', via: 'av' }, who, 'Trained', 'Training')).toEqual({
			action: '/my/learn/team?/training',
			fields: { name: 'Jordan Example', job: 'camera', value: 'Trained', expected: 'Training' }
		});
		expect(
			levelPost('creative', { job: 'photo', via: 'creative' }, who, 'Trained', '').fields.name
		).toBe('Jordan');
		expect(levelPost('youth', { job: 'games', via: 'team' }, who, 'Trained', '')).toEqual({
			action: '/admin/setup?/marks',
			fields: { team: 'youth', job: 'games', mark: '["Jordan Example","","Trained"]' }
		});
	});
});
