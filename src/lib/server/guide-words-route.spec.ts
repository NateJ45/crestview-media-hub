// "Edit" on the guide itself (/admin/wiki/<id>/words.json) over the real migrations: who may read
// and publish a guide's words, that it goes live with a history row, never over someone else's
// change, and never past a saved draft. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createPage, getPageBySlug, saveDraft } from './wiki';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const route = await import('../../routes/(admin)/admin/wiki/[id]/words.json/+server.js');

const locals = (roles: AnyRole[], rota = 'Pat'): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: rota },
	rota,
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/wiki/x/words.json');
type Answer = Record<string, unknown> & { ok: boolean };
async function ask(
	method: 'GET' | 'POST',
	id: string,
	roles: AnyRole[],
	body?: unknown
): Promise<{ status: number; body: Answer }> {
	const request = new Request(url, {
		method,
		...(body ? { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } } : {})
	});
	try {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const r: Response = await (route[method] as any)({
			params: { id },
			locals: locals(roles),
			url,
			request
		});
		return { status: r.status, body: (await r.json()) as Answer };
	} catch (e) {
		if (isHttpError(e)) return { status: e.status, body: { ok: false } };
		throw e;
	}
}

const BODY = 'Hello.\n\n## Turning it on\n\nSwitch it on.';
let id = '';
let worship = '';
const revisions = () =>
	env.DB.raw
		.prepare('SELECT note, edited_by FROM wiki_revisions WHERE page_id = ? ORDER BY id')
		.all(id) as { note: string; edited_by: string }[];

describe('a course lesson, for "Edit this lesson"', () => {
	it('is a guide page underneath: a leader publishes it, it stays a lesson, and a worship leader may not', async () => {
		const made = await createPage(
			env.DB,
			{ title: 'A tour of the booth', summary: 'Look round', body: BODY, area: 'course' },
			'Sam'
		);
		if (!made.ok) throw new Error('no lesson');
		const lesson = made.page.id;
		const read = await ask('GET', lesson, ['coordinator']);
		expect(read.status).toBe(200);
		const { title, summary, body, base } = read.body;
		const sent = { title, summary, body: `${body}\n\nMind the step.`, base };
		expect((await ask('POST', lesson, ['worship:lead'], sent)).status).toBe(403);
		expect((await ask('POST', lesson, ['volunteer'], sent)).status).toBe(403);
		expect((await ask('POST', lesson, ['coordinator'], sent)).status).toBe(200);
		const now = await getPageBySlug(env.DB, made.page.slug);
		expect(now?.area).toBe('course');
		expect(now?.body).toContain('Mind the step.');
	});
});

beforeEach(async () => {
	env.DB = memoryD1();
	const made = await createPage(
		env.DB,
		{
			title: 'Sound desk',
			summary: 'Start here',
			body: BODY,
			area: 'sound',
			jobs: ['sound'],
			ask: 'Jordan'
		},
		'Sam'
	);
	const band = await createPage(
		env.DB,
		{ title: 'Band and booth', body: 'Words', area: 'worship' },
		'Sam'
	);
	if (!made.ok || !band.ok) throw new Error('no page');
	id = made.page.id;
	worship = band.page.id;
});

describe('the words of a guide', () => {
	it('are for guide editors only, and the worship leader for Band and booth only', async () => {
		expect((await ask('GET', id, ['volunteer'])).status).toBe(403);
		expect((await ask('POST', id, ['volunteer'], { title: 'x' })).status).toBe(403);
		expect((await ask('GET', id, ['worship:lead'])).status).toBe(403);
		expect((await ask('GET', worship, ['worship:lead'])).status).toBe(200);
		expect((await ask('GET', 'nope', ['coordinator'])).status).toBe(404);
	});

	it('go live with a history row, and nothing else about the guide changes', async () => {
		const open = (await ask('GET', id, ['coordinator'])).body;
		expect(open).toMatchObject({ ok: true, title: 'Sound desk', body: BODY });
		const sent = { ...open, body: BODY.replace('Switch it', 'Turn it') };
		const was = revisions().length;
		expect((await ask('POST', id, ['coordinator'], sent)).body.ok).toBe(true);
		const live = await getPageBySlug(env.DB, 'sound-desk');
		expect(live).toMatchObject({
			body: 'Hello.\n\n## Turning it on\n\nTurn it on.',
			area: 'sound',
			jobs: ['sound'],
			ask: 'Jordan'
		});
		expect(revisions().length).toBe(was + 1);
		expect(revisions().at(-1)).toMatchObject({
			note: 'Changed "Turning it on"',
			edited_by: 'Pat'
		});
	});

	it('write nothing when nothing changed, and refuse an empty title', async () => {
		const open = (await ask('GET', id, ['coordinator'])).body;
		const was = revisions().length;
		expect((await ask('POST', id, ['coordinator'], open)).body).toMatchObject({
			ok: true,
			unchanged: true
		});
		expect((await ask('POST', id, ['coordinator'], { ...open, title: ' ' })).status).toBe(400);
		expect((await ask('POST', id, ['coordinator'], { title: 'Only' })).status).toBe(400);
		expect(revisions().length).toBe(was);
	});

	it('never write over a change made meanwhile', async () => {
		const open = (await ask('GET', id, ['coordinator'])).body;
		await ask('POST', id, ['coordinator'], { ...open, summary: 'First' });
		const late = await ask('POST', id, ['coordinator'], { ...open, summary: 'Second' });
		expect(late.status).toBe(409);
		expect((await getPageBySlug(env.DB, 'sound-desk'))?.summary).toBe('First');
	});

	it('send a guide with a saved draft to the full editor, and keep the draft', async () => {
		const open = (await ask('GET', id, ['coordinator'])).body as Answer & { base: string };
		const draft = await saveDraft(
			env.DB,
			id,
			{ title: 'Sound desk', body: 'Half done', area: 'sound' },
			'Jordan',
			open.base
		);
		expect(draft.ok).toBe(true);
		expect(await ask('GET', id, ['coordinator'])).toMatchObject({
			status: 409,
			body: { full: true }
		});
		expect((await ask('POST', id, ['coordinator'], { ...open, body: 'New' })).status).toBe(409);
		expect((await getPageBySlug(env.DB, 'sound-desk'))?.body).toBe(BODY);
	});
});
