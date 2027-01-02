// Academy editing (/admin/wiki) over the real migrations: each kind is in the page data only with
// its own capability, the old list addresses forward with their query and keep their capability
// check and their old action names, and every action refuses a person without the capability.
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import { academyEditingForward } from '#lib/leader-forwards.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, publish } from './documents';

// The adapter's `cloudflare:workers` reads its env from this global when the module loads,
// so set it before the routes are imported.
const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};

const academy = await import('./academy-editing-route.js');
const wikiPage = await import('../../routes/(admin)/admin/wiki/+page.server.js');
const old = {
	courses: await import('../../routes/(admin)/admin/courses/+page.server.js'),
	review: await import('../../routes/(admin)/admin/courses/review/+page.server.js'),
	paths: await import('../../routes/(admin)/admin/paths/+page.server.js'),
	checklists: await import('../../routes/(admin)/admin/checklists/+page.server.js'),
	library: await import('../../routes/(admin)/admin/wiki/library/+page.server.js'),
	links: await import('../../routes/(admin)/admin/content/links/+page.server.js')
};

const as = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('admin')
		? 'admin'
		: roles.includes('coordinator')
			? 'coordinator'
			: 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const people = {
	volunteer: as(['volunteer']),
	pastor: as(['guest', 'pastor']),
	viewer: as(['guest', 'viewer']),
	worshipLead: as(['guest', 'worshipLead']),
	editor: as(['volunteer', 'editor']),
	coordinator: as(['volunteer', 'coordinator']),
	admin: as(['volunteer', 'admin'])
};
const url = new URL('https://hub.example/admin/wiki');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });
const post = (o: Record<string, string> = {}) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
const status = async (fn: () => Promise<unknown>) => {
	try {
		await fn();
		return 200;
	} catch (e) {
		return isHttpError(e) ? e.status : isRedirect(e) ? e.status : 0;
	}
};

const quiz = (id: string) => ({
	id,
	type: 'one',
	prompt: `Prompt ${id}`,
	choices: ['a', 'b'],
	answer: 1,
	why: 'Because.',
	checked: false
});
const meta = (extra: Record<string, unknown> = {}) => ({
	summary: 'Placeholder.',
	job: null,
	level: 'Beginner',
	order: 1,
	lessons: [],
	quiz: { passMark: 85, questions: [quiz('e1')] },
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

describe('which kinds each person gets', () => {
	it('is closed to someone with none of the capabilities', async () => {
		for (const who of [people.volunteer, people.pastor, people.viewer])
			expect(await status(() => call(wikiPage.load, { locals: who }))).toBe(403);
	});

	it('gives each kind only with its own capability', async () => {
		const kindsOf = async (who: App.Locals) => {
			const d = await call(wikiPage.load, { locals: who });
			return {
				parts: d.parts,
				present: {
					guides: 'rows' in d,
					courses: 'courses' in d,
					paths: 'paths' in d,
					checklists: 'slots' in d,
					documents: 'documents' in d,
					links: 'lists' in d,
					questions: 'questions' in d
				}
			};
		};
		const all = {
			guides: true,
			courses: true,
			paths: true,
			checklists: true,
			documents: true,
			links: true,
			questions: true
		};
		// Data and permission agree for every kind, so a part is never in the data when it is refused.
		for (const who of [people.worshipLead, people.editor, people.coordinator, people.admin]) {
			const k = await kindsOf(who);
			expect(k.present).toEqual(k.parts);
		}
		expect((await kindsOf(people.admin)).parts).toEqual(all);
		expect((await kindsOf(people.coordinator)).parts).toEqual(all);
		// An editor has no document library (coordinators and admins hold it).
		expect((await kindsOf(people.editor)).parts).toEqual({ ...all, documents: false });
		// A worship leader: the Band and booth guides and the worship courses' questions, nothing else.
		expect((await kindsOf(people.worshipLead)).parts).toEqual({
			guides: true,
			courses: false,
			paths: false,
			checklists: false,
			documents: false,
			links: false,
			questions: true
		});
	});

	it('keeps the guides list exactly as the old page returned it', async () => {
		const d = await call(wikiPage.load, { locals: people.worshipLead });
		expect(Object.keys(d)).toEqual(expect.arrayContaining(['rows', 'archived', 'limited']));
		expect(d.limited).toBe(true);
		const wide = await call(wikiPage.load, { locals: people.coordinator });
		expect(wide.limited).toBe(false);
	});

	it('counts the questions waiting, and a worship leader sees only worship courses', async () => {
		const co = await call(wikiPage.load, { locals: people.coordinator });
		expect(co.questions.total).toBe(2);
		expect(co.questions.inCourses).toBe(2);
		const coDetail = await co.questions.detail;
		expect(coDetail.courses.map((c: { slug: string }) => c.slug).sort()).toEqual(['band', 'tech']);
		const wl = await call(wikiPage.load, { locals: people.worshipLead });
		expect(wl.questions.total).toBe(1);
		const wlDetail = await wl.questions.detail;
		expect(wlDetail.courses.map((c: { slug: string }) => c.slug)).toEqual(['band']);
	});
});

describe('the old addresses', () => {
	it('forward with their query kept, the kind winning, form keys dropped', () => {
		const to = (kind: Parameters<typeof academyEditingForward>[1], q = '') =>
			academyEditingForward(new URL(`https://hub.example/old${q}`), kind);
		expect(to('courses')).toBe('/admin/wiki?kind=courses');
		expect(to('documents', '?view=typing')).toBe('/admin/wiki?kind=documents&view=typing');
		expect(to('questions', '?kind=guides&x=1&/check=')).toBe('/admin/wiki?kind=questions&x=1');
	});

	it('answer 308 for the right capability, with the query, and 403 without it', async () => {
		const cases: [keyof typeof old, string, App.Locals][] = [
			['courses', 'courses', people.editor],
			['review', 'questions', people.worshipLead],
			['paths', 'paths', people.editor],
			['checklists', 'checklists', people.editor],
			['library', 'documents', people.coordinator],
			['links', 'links', people.editor]
		];
		for (const [name, kind, who] of cases) {
			try {
				await call(old[name].load, { locals: who, url: new URL('https://hub.example/old?view=x') });
				expect.unreachable();
			} catch (e) {
				expect(isRedirect(e) && e.status).toBe(308);
				expect(isRedirect(e) && e.location).toBe(`/admin/wiki?kind=${kind}&view=x`);
			}
			expect(await status(() => call(old[name].load, { locals: people.volunteer }))).toBe(403);
		}
		// Each old page asked its own capability, not the page's widest: a worship leader never got these.
		for (const name of ['courses', 'paths', 'checklists', 'library', 'links'] as const)
			expect(await status(() => call(old[name].load, { locals: people.worshipLead }))).toBe(403);
	});

	it('keep their old action names', () => {
		expect(Object.keys(old.courses.actions).sort()).toEqual(['start', 'unarchive']);
		expect(Object.keys(old.review.actions).sort()).toEqual(['change', 'check']);
		expect(Object.keys(old.library.actions).sort()).toEqual(['stillRight', 'unarchive']);
		expect('actions' in old.paths).toBe(false);
		expect('actions' in old.checklists).toBe(false);
		expect('actions' in old.links).toBe(false);
	});
});

describe('the page actions', () => {
	it('has the guides under their own names and the other kinds under distinct ones', () => {
		expect(Object.keys(wikiPage.actions).sort()).toEqual(
			[
				'archive',
				'changeQuestion',
				'checkQuestions',
				'move',
				'restore',
				'startCourse',
				'stillRightDocument',
				'unarchiveCourse',
				'unarchiveDocument'
			].sort()
		);
	});

	// Layout loads do not guard form actions: each one asks its capability again.
	it('refuses a person without the capability, on every action', async () => {
		const needs: Record<string, App.Locals[]> = {
			move: [people.volunteer, people.pastor, people.viewer],
			archive: [people.volunteer, people.pastor, people.viewer],
			restore: [people.volunteer, people.pastor, people.viewer],
			startCourse: [people.volunteer, people.pastor, people.worshipLead],
			unarchiveCourse: [people.volunteer, people.pastor, people.worshipLead],
			checkQuestions: [people.volunteer, people.pastor, people.viewer],
			changeQuestion: [people.volunteer, people.pastor, people.viewer],
			stillRightDocument: [people.volunteer, people.pastor, people.worshipLead, people.editor],
			unarchiveDocument: [people.volunteer, people.pastor, people.worshipLead, people.editor]
		};
		for (const [name, refused] of Object.entries(needs))
			for (const who of refused)
				expect(
					await status(() =>
						call((wikiPage.actions as Record<string, unknown>)[name], {
							locals: who,
							request: post({ slug: 'tech', id: 'e1', title: 'x' })
						})
					),
					`${name}`
				).toBe(403);
	});

	it('starts a course for a leader, brings an archived one back, and checks a question', async () => {
		const bad = await call(wikiPage.actions.startCourse, {
			locals: people.coordinator,
			request: post({ title: '' })
		});
		expect(bad.status).toBe(400);
		expect(bad.data).toMatchObject({ title: '', slug: '' });
		expect(
			await status(() =>
				call(wikiPage.actions.startCourse, {
					locals: people.coordinator,
					request: post({ title: 'Running the stream', summary: ' Start it, watch it, end it. ' })
				})
			)
		).toBe(303);
		const made = await env.DB.prepare(
			`SELECT meta FROM documents WHERE kind = 'course' AND slug = 'running-the-stream'`
		).first<{ meta: string }>();
		expect(JSON.parse(made?.meta ?? '{}').summary).toBe('Start it, watch it, end it.');
		const checked = await call(wikiPage.actions.checkQuestions, {
			locals: people.worshipLead,
			request: post({ slug: 'band', all: '1' })
		});
		expect(checked.ok).toBe(true);
		// A worship leader cannot check another team's course.
		const other = await call(wikiPage.actions.checkQuestions, {
			locals: people.worshipLead,
			request: post({ slug: 'tech', all: '1' })
		});
		expect(other.status).toBe(404);
	});
});
