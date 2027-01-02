// What each kind of leader may change about one person, as GET /my/team/leader answers it for the
// panel on People: only the parts that viewer could save are in the answer, so nobody is shown (or
// sent) more than their own pages already gave them. The writes themselves are the old actions and
// are tested where they live; here one round trip proves the panel's fields are the ones they read.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import { rolesOf, type AnyRole } from '#lib/capabilities.js';
import { levelOf, nothingToEdit, type PersonEdit } from '#lib/person-edit.js';
import { emailSlip } from '#lib/roster-edit.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { markMinor } from './minors';
import { seedRota } from './rota-seed.testutil';

const env: { DB: ReturnType<typeof memoryD1>; PUBLIC_ORIGIN: string } = {
	DB: null as never,
	PUBLIC_ORIGIN: 'https://hub.example'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(team)/my/team/leader/+server.js');
const { marksTeams } = await import('./person-edit');
const { callAction } = await import('./sheet');
const { refreshMirror } = await import('./sync');

const avLead = rolesOf('coordinator');
const creativeLead = rolesOf('volunteer', [], ['creative:member', 'creative:lead']);
const worshipLead = rolesOf('volunteer', [], ['worship:member', 'worship:lead']);
const admin = rolesOf('admin');
const member = rolesOf('volunteer', [], ['av:member']);
const pastor: AnyRole[] = ['guest', 'pastor'];

type Answer = { glance: unknown; signOff: boolean; edit: PersonEdit };
async function ask(roles: AnyRole[], who = 'Jordan'): Promise<Answer | number> {
	const url = new URL(`https://hub.example/my/team/leader?who=${encodeURIComponent(who)}`);
	const locals = {
		user: { id: 'u', email: 'pat@example.org', name: 'Pat Kim' },
		rota: 'Pat',
		role: roles.includes('volunteer') ? 'volunteer' : 'guest',
		roles
	};
	try {
		const r: Response = await route.GET({ url, locals } as never);
		return (await r.json()) as Answer;
	} catch (e) {
		if (isHttpError(e)) return e.status;
		throw e;
	}
}
const asked = async (roles: AnyRole[], who?: string) => (await ask(roles, who)) as Answer;
const jobs = (e: PersonEdit, team: string) =>
	e.teams.find((t) => t.team === team)?.jobs.map((j) => j.job) ?? [];

beforeEach(async () => {
	env.DB = memoryD1();
	await seedRota(env.DB);
});

describe('who is given what', () => {
	it('a volunteer and a leader of neither rota are refused', async () => {
		for (const roles of [member, worshipLead]) {
			expect(marksTeams(roles)).toEqual([]);
			expect(await ask(roles)).toBe(403);
		}
	});

	it('an AV leader gets AV jobs and the Roster row, and no Creative or access part', async () => {
		const { edit, glance } = await asked(avLead);
		expect(glance).not.toBeNull();
		expect(jobs(edit, 'av')).toEqual(expect.arrayContaining(['sound', 'pro', 'stream', 'camera']));
		expect(edit.teams.map((t) => t.team)).toEqual(['av']);
		expect(edit.roster?.status).toBe('On rota');
		expect(edit.roster?.email).toContain('@');
		expect(edit.creative).toBeNull();
		expect(edit.access).toBeNull();
	});

	it('somebody not on the schedule can be given a job, and the first mark is kept', async () => {
		// As the app does it: the write, then the lists the pages read.
		const act = async (a: Parameters<typeof callAction>[1]) => {
			const r = await callAction({ DB: env.DB }, a);
			await refreshMirror(env);
			return r;
		};
		const added = await act({
			action: 'addRosterPerson',
			by: 'Pat',
			name: 'Dana Newcomer',
			email: 'dana@example.org'
		});
		expect(added).toMatchObject({ ok: true, rota: 'Dana' });
		const sound = async () =>
			(await asked(avLead, 'Dana')).edit.teams
				.find((t) => t.team === 'av')
				?.jobs.find((j) => j.job === 'sound');
		expect(await sound()).toMatchObject({ mark: '', under: 'Dana Newcomer' });
		const mark = { action: 'setTraining', by: 'Pat', job: 'sound', value: 'Training' } as const;
		expect(await act({ ...mark, name: 'Dana Newcomer', expected: '' })).toMatchObject({ ok: true });
		expect((await sound())?.mark).toBe('Training');
		// A Creative leader's from the day they do Photo or Video, and "not found" until then.
		expect(await ask(creativeLead, 'Dana')).toBe(404);
		expect(await act({ ...mark, job: 'photo', name: 'Dana Newcomer', expected: '' })).toMatchObject(
			{ ok: true }
		);
		expect(jobs((await asked(creativeLead, 'Dana')).edit, 'creative')).toContain('photo');
		// Nobody on the list by that name: nothing is made for them.
		expect(await act({ ...mark, name: 'Nobody At All' })).toMatchObject({ ok: false });
	});

	it('a Creative leader gets Photo and Video alone: no glance, no Roster row, no email', async () => {
		const answer = await asked(creativeLead);
		expect(answer.glance).toBeNull();
		expect(answer.edit.teams.map((t) => t.team)).toEqual(['creative']);
		expect(answer.edit.teams[0].jobs.every((j) => j.upOnly)).toBe(true);
		expect(answer.edit.creative).toBe(false);
		expect(answer.edit.roster).toBeNull();
		expect(answer.edit.holds).toEqual([]);
		expect(answer.edit.access).toBeNull();
		expect(JSON.stringify(answer)).not.toContain('@');
	});

	it('an admin gets every part', async () => {
		const { edit } = await asked(admin);
		expect(edit.teams.map((t) => t.team)).toEqual(expect.arrayContaining(['av', 'creative']));
		expect(edit.roster).not.toBeNull();
		expect(edit.access?.key).toBe('rota:jordan');
		expect(edit.access?.teams.map((t) => t.team)).toEqual(
			expect.arrayContaining(['av', 'creative', 'worship'])
		);
	});

	it('the pastor reads and is offered nothing to change', async () => {
		const { edit, glance } = await asked(pastor);
		expect(glance).not.toBeNull();
		expect(nothingToEdit(edit)).toBe(true);
	});

	it('a name nobody has is not found, in every part', async () => {
		expect(await ask(admin, 'Nobody At All')).toBe(404);
	});

	it('an under-18 email the rule keeps back is said to be kept, never sent', async () => {
		const before = (await asked(avLead)).edit.roster?.email ?? '';
		expect((await markMinor(env.DB, 'Jordan', '2029-03', 'Pat', new Date())).ok).toBe(true);
		const answer = await asked(avLead);
		expect(answer.edit.roster?.email).toBeNull();
		expect(JSON.stringify(answer)).not.toContain(before);
	});
});

describe('the words and checks the panel uses', () => {
	it('reads a blank, a dash and "Not trained" as not yet', () => {
		for (const v of [undefined, '', '—', 'Not trained']) expect(levelOf(v)).toBe('Not trained');
		expect(levelOf(' Trained ')).toBe('Trained');
	});

	it('wants a whole address, and lets an empty one through', () => {
		expect(emailSlip('sam@example')).toMatch(/whole address/);
		expect(emailSlip('sam@example.com')).toBeNull();
		expect(emailSlip('')).toBeNull();
	});
});
