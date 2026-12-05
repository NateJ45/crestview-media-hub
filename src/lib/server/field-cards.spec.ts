// Field cards over the real migrations: who may edit, Save keeps a draft, Publish goes live,
// readers never see a draft or an error, and ticks are kept only for the person's own claimed
// shoot, in its job, for before and after lines. Placeholder names and shoots only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { defaultFieldCard } from '#lib/field-cards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { getFieldCard, myTicks, setTick, tickShoot } from './field-cards';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const editor = await import('../../routes/(admin)/admin/content/field-cards/+page.server.js');
const reader = await import('../../routes/(team)/my/shoots/card/[job]/+page.server.js');

const locals = (roles: AnyRole[], rota = 'Pat'): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: rota },
	rota,
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const LEAD: AnyRole[] = ['volunteer', 'creative:lead'];
const MEMBER: AnyRole[] = ['volunteer', 'creative:member'];
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return f;
};
const edUrl = (job = 'photo') =>
	new URL(`https://hub.example/admin/content/field-cards?job=${job}`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const act = (name: string, roles: AnyRole[], f = new FormData(), job = 'photo'): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(editor.actions as any)[name]({
		request: { formData: async () => f },
		locals: locals(roles),
		url: edUrl(job),
		params: {}
	});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const read = (roles: AnyRole[], job: string, query = '', rota = 'Pat'): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(reader.load as any)({
		locals: locals(roles, rota),
		url: new URL(`https://hub.example/my/shoots/card/${job}${query}`),
		params: { job }
	});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const tick = (roles: AnyRole[], o: Record<string, string>, rota = 'Pat'): Promise<any> =>
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	(reader.actions as any).tick({
		request: { formData: async () => form(o) },
		locals: locals(roles, rota),
		url: new URL('https://hub.example/my/shoots/card/photo'),
		params: { job: 'photo' }
	});

const withIntro = (intro: string) => {
	const { job: _j, ...meta } = defaultFieldCard('photo');
	return JSON.stringify({ ...meta, intro });
};

function addShoot(id: string, status = 'open') {
	env.DB.raw
		.prepare(
			`INSERT INTO shoots (id, date, start, title, kind, needs, status, created_by, created_at, updated_at)
			 VALUES (?, '2026-12-13', '09:30', 'Placeholder Sunday', 'both', 2, ?, 'Jordan', 'x', 'x')`
		)
		.run(id, status);
}
function claim(shoot: string, person: string, job: 'photo' | 'video', archived = false) {
	env.DB.raw
		.prepare(
			`INSERT INTO shoot_claims (shoot_id, person, job, claimed_at, archived_at) VALUES (?, ?, ?, 'x', ?)`
		)
		.run(shoot, person, job, archived ? 'y' : null);
}
const BEFORE = defaultFieldCard('photo').lines.find((l) => l.section === 'before')!.id;
const RULE = defaultFieldCard('photo').lines.find((l) => l.section === 'rules')!.id;

beforeEach(() => {
	env.DB = memoryD1();
});

describe('field card editor', () => {
	it('is closed to a member, open to the Creative lead and leaders', async () => {
		await expect(
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			(editor.load as any)({ locals: locals(MEMBER), url: edUrl(), params: {} })
		).rejects.toSatisfy((e) => isHttpError(e) && e.status === 403);
		for (const name of ['save', 'publish', 'restore', 'archive', 'unarchive'])
			await expect(act(name, MEMBER, form({ card: withIntro('x'), note: 'x' }))).rejects.toSatisfy(
				(e) => isHttpError(e) && e.status === 403
			);
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const d = await (editor.load as any)({ locals: locals(LEAD), url: edUrl(), params: {} });
		expect(d.card.settings.length).toBeGreaterThan(0);
		expect(d.doc).toBeNull();
	});

	it('Save keeps a draft readers do not see; Publish makes it live', async () => {
		const saved = await act(
			'save',
			LEAD,
			form({ card: withIntro('Placeholder intro'), note: 'One' })
		);
		expect(saved.message).toMatch(/Saved/);
		expect((await getFieldCard(env.DB, 'photo')).intro).not.toBe('Placeholder intro');
		await act('publish', LEAD, form({ card: withIntro('Placeholder intro'), note: 'Live' }));
		expect((await getFieldCard(env.DB, 'photo')).intro).toBe('Placeholder intro');
		expect((await getFieldCard(env.DB, 'video')).intro).toBe(defaultFieldCard('video').intro);
	});

	it('refuses an empty list and a missing note, saving nothing', async () => {
		const { job: _j, ...meta } = defaultFieldCard('photo');
		const bad = await act(
			'save',
			LEAD,
			form({ card: JSON.stringify({ ...meta, steps: [] }), note: 'x' })
		);
		expect(bad.status).toBe(400);
		const noNote = await act('save', LEAD, form({ card: withIntro('y'), note: '' }));
		expect(noNote.data.noteProblem).toBe(true);
		expect((await getFieldCard(env.DB, 'photo')).intro).toBe(defaultFieldCard('photo').intro);
	});

	it('archive goes back to the built-in card', async () => {
		await act('publish', LEAD, form({ card: withIntro('Placeholder intro'), note: 'Live' }));
		await act('archive', LEAD);
		expect((await getFieldCard(env.DB, 'photo')).intro).toBe(defaultFieldCard('photo').intro);
	});
});

describe('field card reader', () => {
	it('needs shoots.read; an AV-only volunteer and a worship reader are refused', async () => {
		for (const roles of [['volunteer'], ['guest', 'worship']] as AnyRole[][])
			await expect(read(roles, 'photo')).rejects.toSatisfy(
				(e) => isHttpError(e) && e.status === 403
			);
		const d = await read(MEMBER, 'photo');
		expect(d.card.job).toBe('photo');
		expect(d.shoot).toBeNull();
	});

	it('404s for a job with no card', async () => {
		await expect(read(MEMBER, 'sound')).rejects.toSatisfy(
			(e) => isHttpError(e) && e.status === 404
		);
	});

	it('opens the ticks only for the person’s own live claim in that job', async () => {
		addShoot('s1');
		claim('s1', 'Pat', 'photo');
		claim('s1', 'Sam', 'video');
		expect((await read(MEMBER, 'photo', '?shoot=s1')).shoot?.id).toBe('s1');
		expect((await read(MEMBER, 'video', '?shoot=s1')).shoot).toBeNull();
		expect((await read(MEMBER, 'photo', '?shoot=s1', 'Jordan')).shoot).toBeNull();
		addShoot('s2', 'archived');
		claim('s2', 'Pat', 'photo');
		expect(await tickShoot(env.DB, 'Pat', 's2', 'photo')).toBeNull();
		addShoot('s3');
		claim('s3', 'Pat', 'photo', true);
		expect(await tickShoot(env.DB, 'Pat', 's3', 'photo')).toBeNull();
	});

	it('ticks and unticks a before line, once, and refuses a rule line or someone else’s shoot', async () => {
		addShoot('s1');
		claim('s1', 'Pat', 'photo');
		expect(await tick(MEMBER, { shoot: 's1', item: BEFORE, on: '1' })).toMatchObject({ on: true });
		await tick(MEMBER, { shoot: 's1', item: BEFORE, on: '1' });
		expect(await myTicks(env.DB, 'Pat', 's1', 'photo')).toEqual([BEFORE]);
		expect((await read(MEMBER, 'photo', '?shoot=s1')).ticks).toEqual([BEFORE]);

		const rule = await tick(MEMBER, { shoot: 's1', item: RULE, on: '1' });
		expect(rule.status).toBe(400);
		const theirs = await tick(MEMBER, { shoot: 's1', item: BEFORE, on: '1' }, 'Jordan');
		expect(theirs.status).toBe(400);

		await tick(MEMBER, { shoot: 's1', item: BEFORE, on: '0' });
		expect(await myTicks(env.DB, 'Pat', 's1', 'photo')).toEqual([]);
		// Untick archives: the row stays.
		const rows = env.DB.raw.prepare('SELECT count(*) AS n FROM field_card_ticks').get() as {
			n: number;
		};
		expect(rows.n).toBe(1);
	});

	it('refuses a tick from someone off the rota', async () => {
		addShoot('s1');
		claim('s1', 'Pat', 'photo');
		const r = await tick(['guest', 'creative:member'], { shoot: 's1', item: BEFORE, on: '1' });
		expect(r.status).toBe(403);
		expect(await setTick(env.DB, 'Pat', 's1', defaultFieldCard('photo'), 'unknown', true)).toEqual({
			ok: false,
			problem: 'unknown-item'
		});
	});
});
