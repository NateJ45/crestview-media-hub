// Security review 2026-12 (docs/SECURITY-REVIEW-2026-12.md): form actions in (team) guard
// themselves, because layout loads never run for a form POST, and a course lesson opened at
// /wiki/<slug> follows its course's audience. Real migrations (node:sqlite), placeholder
// names only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import fixture from '../../../fixtures/snapshot.json';
import type { Snapshot } from '#lib/rota-types.js';
import { rolesOf } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { upsertSnapshot } from './db';
import { createDocument, publish } from './documents';
import { createPage } from './wiki';

const env: { DB: ReturnType<typeof memoryD1>; FORMS_IN_APP: string; SHEET_SECRET: string } = {
	DB: null as never,
	FORMS_IN_APP: 'on',
	SHEET_SECRET: 'test-secret'
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const checkIn = await import('../../routes/(team)/my/check-in/+page.server.js');
const problem = await import('../../routes/(team)/my/problem/+page.server.js');
const cant = await import('../../routes/(team)/my/cant-make-it/+page.server.js');
const checklist = await import('../../routes/(team)/my/checklist/+page.server.js');
const guideRead = await import('../../routes/(team)/wiki/[...slug]/+page.server.js');

const nobody = (): App.Locals => ({
	user: null,
	rota: null,
	role: null,
	roles: [],
	shared: false,
	onRota: false
});
const guest = (): App.Locals => ({
	user: { id: 'u-guest', email: 'someone@example.org', name: 'Riley Guest' },
	rota: 'Riley Guest',
	role: 'guest',
	roles: rolesOf('guest', ['viewer']),
	shared: false,
	onRota: false
});
const volunteer = (): App.Locals => ({
	user: { id: 'u-pat', email: 'pat@example.org', name: 'Pat' },
	rota: 'Pat',
	role: 'volunteer',
	roles: rolesOf('volunteer'),
	shared: false,
	onRota: true
});
const creativeGuest = (): App.Locals => ({
	...guest(),
	roles: rolesOf('guest', [], ['creative:member'])
});

const url = new URL('https://hub.example/my');
const post = () => new Request('https://hub.example/my', { method: 'POST', body: new FormData() });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) =>
	fn({ url, depends: () => {}, setHeaders: () => {}, ...ev });

async function outcome(p: Promise<unknown>): Promise<string | number> {
	try {
		await p;
		return 'ok';
	} catch (e) {
		if (isRedirect(e)) return `redirect ${e.location}`;
		if (isHttpError(e)) return e.status;
		throw e;
	}
}

beforeEach(async () => {
	env.DB = memoryD1();
	await upsertSnapshot(env.DB, structuredClone(fixture) as Snapshot);
});

describe('(team) form actions guard themselves', () => {
	const actions = [
		['/my/check-in', checkIn.actions.default],
		['/my/problem', problem.actions.default],
		['/my/cant-make-it', cant.actions.default],
		['/my/checklist ?/tick', checklist.actions.tick]
	] as const;

	it('sends someone who is not signed in to sign in, before anything is read or sent', async () => {
		const fetcher = vi.spyOn(globalThis, 'fetch');
		for (const [, fn] of actions) {
			const r = await outcome(call(fn, { locals: nobody(), request: post() }));
			expect(String(r)).toMatch(/^redirect \/sign-in/);
		}
		expect(fetcher).not.toHaveBeenCalled();
		fetcher.mockRestore();
	});

	it('sends a signed-in guest off the rota (church staff) to their own page', async () => {
		for (const [, fn] of actions) {
			const r = await outcome(call(fn, { locals: guest(), request: post() }));
			expect(String(r)).toMatch(/^redirect /);
			expect(String(r)).not.toMatch(/sign-in/);
		}
	});

	it('still lets a rota volunteer through to the form checks', async () => {
		// An empty form is refused by the form's own checks (a 400), not by the guard.
		for (const [path, fn] of actions.slice(0, 2)) {
			const r = await outcome(call(fn, { locals: volunteer(), request: post() }));
			expect(r, path).toBe('ok');
		}
	});
});

describe('/wiki/<slug> for a course lesson', () => {
	async function seed() {
		const doc = await createDocument(
			env.DB,
			{
				kind: 'course',
				slug: 'band-basics',
				title: 'Band basics',
				body: '',
				meta: {
					summary: 'A short course.',
					job: null,
					team: 'worship',
					level: 'Beginner',
					order: 0,
					lessons: [{ id: 'one', guide: 'learn/band-basics/one', minutes: 5, links: [] }],
					quiz: {
						passMark: 50,
						questions: [
							{ id: 'q1', prompt: 'Which?', choices: ['This', 'That'], answer: 0, why: 'Yes.' }
						]
					}
				}
			},
			'Sam'
		);
		if (!doc.ok) throw new Error('course');
		await publish(env.DB, doc.doc.id, 'Sam');
		for (const [slug, title] of [
			['learn/band-basics/one', 'Lesson one'],
			['learn/draft-course/one', 'Draft lesson']
		]) {
			const p = await createPage(
				env.DB,
				{ title, area: 'course', body: 'Placeholder lesson text.', slug },
				'Sam'
			);
			if (!p.ok) throw new Error(`page ${JSON.stringify(p)}`);
		}
	}
	const read = (locals: App.Locals, slug: string) =>
		outcome(call(guideRead.load, { locals, params: { slug }, parent: async () => ({ tree: [] }) }));

	it('opens for someone the course is open to', async () => {
		await seed();
		expect(await read(volunteer(), 'learn/band-basics/one')).toBe('ok');
	});

	it('is a 404 for someone the course is not open to, and for a course that is not live', async () => {
		await seed();
		expect(await read(creativeGuest(), 'learn/band-basics/one')).toBe(404);
		expect(await read(volunteer(), 'learn/draft-course/one')).toBe(404);
	});
});

// Performance round two: a layout's guard runs beside the page's load, not before it, so a page
// load that reads D1 guards itself (docs/PERFORMANCE.md).
describe('page loads guard themselves', () => {
	it('/my sends a signed-out visit to sign in before any D1 read', async () => {
		env.DB = memoryD1();
		const prepare = vi.spyOn(env.DB, 'prepare');
		const home = await import('../../routes/(team)/my/+page.server.js');
		const load = home.load as unknown as (e: unknown) => Promise<unknown>;
		const url = new URL('https://hub.test/my');
		const err = await load({ locals: nobody(), url, depends() {} }).catch((e: unknown) => e);
		expect(isRedirect(err)).toBe(true);
		expect(prepare).not.toHaveBeenCalled();
	});
});
