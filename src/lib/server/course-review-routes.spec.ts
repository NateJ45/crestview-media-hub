// The "Questions to check" page (/admin/courses/review) over the real migrations: who may
// open it, what a worship leader sees, and that a tick goes through tickChecked. Placeholder
// content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish } from './documents';

// The adapter's `cloudflare:workers` reads its env from this global when the module loads,
// so set it before the route is imported.
const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

// The list is a kind of Academy editing now; its load and actions live in academy-editing-route.ts.
const academy = await import('./academy-editing-route.js');
const review = { load: academy.reviewLoad, actions: academy.reviewActions };

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/courses/review');
const form = (o: Record<string, string | string[]>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) for (const x of [v].flat()) f.append(k, x);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });

const q = (id: string, extra: Record<string, unknown> = {}) => ({
	id,
	type: 'one',
	prompt: `Prompt ${id}`,
	choices: ['a', 'b'],
	answer: 1,
	why: 'Because.',
	checked: false,
	...extra
});
const meta = (extra: Record<string, unknown> = {}) => ({
	summary: 'Placeholder.',
	job: null,
	level: 'Beginner',
	order: 1,
	lessons: [
		{
			id: 'one',
			guide: 'learn/x/one',
			minutes: 3,
			links: [],
			check: { questions: [q('c1'), q('c2', { type: 'order', answer: undefined, checked: true })] }
		}
	],
	quiz: { passMark: 85, questions: [q('e1'), q('e2', { checked: true })] },
	...extra
});

async function course(slug: string, m: unknown) {
	const r = await createDocument(
		env.DB,
		{ kind: 'course', slug, title: `Course ${slug}`, body: '', meta: m as Record<string, unknown> },
		'Pat'
	);
	if (!r.ok) throw new Error(r.problem);
	await publish(env.DB, r.doc.id, 'Pat');
}

beforeEach(async () => {
	env.DB = memoryD1();
	await course('tech', meta());
	await course('band', meta({ team: 'worship' }));
});

const refused = async (fn: () => Promise<unknown>) => {
	try {
		await fn();
		expect.unreachable();
	} catch (e) {
		return isHttpError(e) ? e.status : 0;
	}
};

describe('/admin/courses/review', () => {
	it('is closed to a volunteer, load and action alike', async () => {
		const l = locals(['volunteer']);
		expect(await refused(() => call(review.load, { locals: l }))).toBe(403);
		expect(
			await refused(() =>
				call(review.actions.check, { locals: l, request: form({ slug: 'tech', id: 'c1' }) })
			)
		).toBe(403);
	});

	it('lists unchecked questions by lesson check and final exam for a leader', async () => {
		const r = await call(review.load, { locals: locals(['volunteer', 'coordinator']) });
		expect(r.total).toBe(4);
		const tech = r.courses.find((c: { slug: string }) => c.slug === 'tech');
		expect(tech.groups.map((g: { label: string }) => g.label)).toEqual([
			'Lesson 1 check',
			'Final exam'
		]);
		expect(tech.groups[0].questions.map((x: { id: string }) => x.id)).toEqual(['c1']);
		expect(tech.groups[0].questions[0].lines).toEqual([
			{ text: 'a', right: false },
			{ text: 'b', right: true }
		]);
	});

	it('shows a worship leader only worship-team courses, and refuses the others', async () => {
		const wl = locals(['guest', 'worshipLead']);
		const r = await call(review.load, { locals: wl });
		expect(r.courses.map((c: { slug: string }) => c.slug)).toEqual(['band']);
		expect(r.courses[0].canEdit).toBe(false);
		const out = await call(review.actions.check, {
			locals: wl,
			request: form({ slug: 'tech', id: 'c1' })
		});
		expect(out.status).toBe(404);
		const co = await call(review.load, { locals: locals(['volunteer', 'coordinator']) });
		expect(co.courses.find((c: { slug: string }) => c.slug === 'tech').unchecked).toBe(2);
	});

	it('marks one question, then the rest of a course, checked', async () => {
		const co = locals(['volunteer', 'coordinator']);
		const one = await call(review.actions.check, {
			locals: co,
			request: form({ slug: 'tech', id: 'c1' })
		});
		expect(one.ok).toBe(true);
		let r = await call(review.load, { locals: co });
		expect(r.courses.find((c: { slug: string }) => c.slug === 'tech').unchecked).toBe(1);
		const all = await call(review.actions.check, {
			locals: co,
			request: form({ slug: 'tech', all: '1' })
		});
		expect(all.ok).toBe(true);
		r = await call(review.load, { locals: co });
		expect(r.courses.map((c: { slug: string }) => c.slug)).toEqual(['band']);
		// A worship leader may tick a worship-team course.
		const wl = await call(review.actions.check, {
			locals: locals(['guest', 'worshipLead']),
			request: form({ slug: 'band', all: '1' })
		});
		expect(wl.ok).toBe(true);
		r = await call(review.load, { locals: co });
		expect(r.total).toBe(0);
	});

	it('sends a "Needs a change" note: leaders only, worship leaders on worship courses only, never audited with its words', async () => {
		const co = locals(['volunteer', 'coordinator']);
		const wl = locals(['guest', 'worshipLead']);
		const send = (l: App.Locals, slug: string) =>
			call(review.actions.change, {
				locals: l,
				request: form({ slug, id: 'c1', note: 'Secret wording here' })
			});
		expect(await refused(() => send(locals(['volunteer']), 'tech'))).toBe(403);
		expect((await send(wl, 'tech')).status).toBe(404);
		expect((await send(wl, 'band')).ok).toBe(true);
		const out = await send(co, 'tech');
		expect(out.ok).toBe(true);
		const r = await call(review.load, { locals: co });
		const tech = r.courses.find((c: { slug: string }) => c.slug === 'tech');
		expect(tech.unchecked).toBe(2); // still waiting for a check
		expect(tech.groups[0].questions[0].sent).toMatchObject({ note: 'Secret wording here' });
		const rows = env.DB.raw.prepare('SELECT action, detail FROM audit').all() as unknown as {
			action: string;
		}[];
		expect(rows.some((x: { action: string }) => x.action === 'course.change-requested')).toBe(true);
		expect(JSON.stringify(rows)).not.toContain('Secret wording');
	});
});
