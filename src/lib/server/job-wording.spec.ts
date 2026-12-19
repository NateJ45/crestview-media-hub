// Job wording over the real migrations: fallback to the code words, publish then read,
// restore, archive, the public page merge (loadPage) and the two screens, including a 403
// for a role without pages.edit and a conflict. Placeholder words only (Sam, Pat).
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole } from '#lib/capabilities.js';
import type { ControlRoomBlock } from '#lib/blocks/types.js';
import { defaultPage } from '#lib/content/pages/index.js';
import { JOB_KIND, JOB_KEYS_ALL, defaultJobWording } from '#lib/job-wording.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { createDocument, getBySlug, listRevisions, publish, saveDraft } from './documents';
import {
	archiveJobWording,
	getJobWording,
	getPublishedJobFields,
	listJobs,
	publishJobWording,
	restoreJobWording,
	saveJobWording,
	unarchiveJobWording
} from './job-wording';
import { loadPage, PAGE_KIND } from './public-pages';

const env: { DB: ReturnType<typeof memoryD1> } = { DB: null as never };
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const listScreen = await import('../../routes/(admin)/admin/content/jobs/+page.server.js');
const wordsScreen = await import('../../routes/(admin)/admin/content/+page.server.js');
const editScreen = await import('../../routes/(admin)/admin/content/jobs/[key]/+page.server.js');

const mine = {
	text: 'Sam keeps the sound clear.',
	time: 'One service',
	when: 'Arrive early.',
	need: 'Nothing to start.',
	cta: 'Try Sound',
	why: 'Everyone hears.',
	learn: 'A few Sundays.',
	tips: 'Check the mics first.\nListen before you move a fader.'
};

const locals = (roles: AnyRole[]): App.Locals => ({
	user: { id: 'u1', email: 'pat@example.com', name: 'Pat' },
	rota: 'Pat',
	role: roles.includes('coordinator') ? 'coordinator' : 'volunteer',
	roles,
	shared: false,
	onRota: true
});
const url = new URL('https://hub.example/admin/content/jobs/sound');
const form = (o: Record<string, string>) => {
	const f = new FormData();
	for (const [k, v] of Object.entries(o)) f.set(k, v);
	return new Request('https://hub.example/x', { method: 'POST', body: f });
};
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const call = (fn: any, ev: Record<string, unknown>) => fn({ url, depends: () => {}, ...ev });
const coord = locals(['volunteer', 'coordinator']);

beforeEach(() => {
	env.DB = memoryD1();
});

async function status(p: Promise<unknown>) {
	try {
		await p;
		return 200;
	} catch (e) {
		return isHttpError(e) || isRedirect(e) ? e.status : 500;
	}
}

describe('getJobWording', () => {
	it('is the code words with no document, a draft only, or an invalid published one', async () => {
		const code = defaultJobWording('sound');
		expect((await getJobWording(env.DB)).sound).toEqual(code);
		await saveJobWording(env.DB, 'sound', mine, 'First go', 'Pat');
		expect((await getJobWording(env.DB)).sound).toEqual(code);
		const bad = await createDocument(
			env.DB,
			{ kind: JOB_KIND, slug: 'pp', title: 'x', meta: { text: '', time: 7, cta: '<i>x</i>' } },
			'Pat'
		);
		if (!bad.ok) throw new Error('create failed');
		await publish(env.DB, bad.doc.id, 'Pat');
		expect((await getJobWording(env.DB)).pp).toEqual(defaultJobWording('pp'));
		expect(await getPublishedJobFields(env.DB)).toEqual({});
	});

	it('shows published words over the defaults and lists every job', async () => {
		await saveJobWording(env.DB, 'sound', mine, 'First go', 'Pat');
		expect((await publishJobWording(env.DB, 'sound', 'Pat', 'Live')).ok).toBe(true);
		const all = await getJobWording(env.DB);
		expect(all.sound).toEqual(mine);
		expect(all.pp).toEqual(defaultJobWording('pp'));
		expect(Object.keys(all)).toEqual([...JOB_KEYS_ALL]);
		const rows = await listJobs(env.DB);
		expect(rows.find((r) => r.key === 'sound')).toMatchObject({ state: 'live', editedBy: 'Pat' });
		expect(rows.find((r) => r.key === 'pp')?.state).toBe('code');
	});

	it('keeps readers on the published copy while a draft is saved, and restores an old one as a draft', async () => {
		await saveJobWording(env.DB, 'sound', mine, 'One', 'Pat');
		await publishJobWording(env.DB, 'sound', 'Pat');
		const doc = (await getBySlug(env.DB, JOB_KIND, 'sound'))!;
		await saveJobWording(env.DB, 'sound', { ...mine, text: 'Jordan runs the desk.' }, 'Two', 'Sam');
		expect((await getJobWording(env.DB)).sound.text).toBe(mine.text);
		expect((await listJobs(env.DB)).find((r) => r.key === 'sound')?.state).toBe('changes');
		// Revisions are newest first: the last 'save' is the first one.
		const saves = (await listRevisions(env.DB, doc.id)).filter((r) => r.action === 'save');
		const r = await restoreJobWording(env.DB, 'sound', saves[saves.length - 1].id, 'Pat');
		expect(r.ok && r.doc.meta.text).toBe(mine.text);
		expect((await getJobWording(env.DB)).sound.text).toBe(mine.text);
	});

	it('goes back to the code words when archived and returns on bring-back', async () => {
		await saveJobWording(env.DB, 'sound', mine, 'One', 'Pat');
		await publishJobWording(env.DB, 'sound', 'Pat');
		await archiveJobWording(env.DB, 'sound', 'Pat');
		expect((await getJobWording(env.DB)).sound).toEqual(defaultJobWording('sound'));
		expect(await getBySlug(env.DB, JOB_KIND, 'sound')).not.toBeNull();
		await unarchiveJobWording(env.DB, 'sound', 'Pat');
		expect((await getJobWording(env.DB)).sound).toEqual(mine);
	});
});

describe('loadPage', () => {
	const soundOf = (meta: ReturnType<typeof defaultPage>) =>
		meta.blocks
			.filter((b): b is ControlRoomBlock => b.type === 'controlRoom')
			.flatMap((b) => b.jobs)
			.filter((j) => j.key === 'sound');

	it('lays a published job document over the code default page', async () => {
		await saveJobWording(env.DB, 'sound', mine, 'One', 'Pat');
		await publishJobWording(env.DB, 'sound', 'Pat');
		const page = await loadPage(env.DB, 'av');
		expect(page.source).toBe('code');
		const jobs = soundOf(page.meta);
		expect(jobs.length).toBeGreaterThan(0);
		for (const j of jobs) {
			expect(j.text).toBe(mine.text);
			expect(j.cta).toBe(mine.cta);
		}
	});

	it('wins over a page the people have edited, field by field, and never over the name', async () => {
		const meta = structuredClone(defaultPage('av'));
		for (const b of meta.blocks)
			if (b.type === 'controlRoom')
				for (const j of b.jobs) {
					j.text = 'Words typed into the page.';
					j.when = 'Page words for Sunday.';
				}
		const made = await createDocument(
			env.DB,
			{ kind: PAGE_KIND, slug: 'av', title: 'AV Team', meta },
			'Pat'
		);
		if (!made.ok) throw new Error('create failed');
		await publish(env.DB, made.doc.id, 'Pat');
		// Only "text" is said by the job document: "when" stays the page's.
		const job = await createDocument(
			env.DB,
			{ kind: JOB_KIND, slug: 'sound', title: 'Sound wording', meta: { text: mine.text } },
			'Pat'
		);
		if (!job.ok) throw new Error('create failed');
		await publish(env.DB, job.doc.id, 'Pat');
		const page = await loadPage(env.DB, 'av');
		expect(page.source).toBe('document');
		for (const j of soundOf(page.meta)) {
			expect(j.text).toBe(mine.text);
			expect(j.when).toBe('Page words for Sunday.');
			expect(j.name).toBe('Sound');
		}
		for (const b of page.meta.blocks)
			if (b.type === 'controlRoom')
				for (const j of b.jobs.filter((x) => x.key !== 'sound'))
					expect(j.text).toBe('Words typed into the page.');
	});

	it('leaves the page alone when the job document is only a draft', async () => {
		await saveJobWording(env.DB, 'sound', mine, 'One', 'Pat');
		const page = await loadPage(env.DB, 'av');
		for (const j of soundOf(page.meta)) expect(j.text).not.toBe(mine.text);
	});
});

describe('/admin/content/jobs', () => {
	it('is closed to a role without pages.edit, in the load and every action', async () => {
		const vol = locals(['volunteer']);
		expect(await status((async () => call(listScreen.load, { locals: vol }))())).toBe(403);
		expect(await status(call(editScreen.load, { locals: vol, params: { key: 'sound' } }))).toBe(
			403
		);
		for (const name of ['save', 'publish', 'restore', 'archive', 'unarchive'] as const)
			expect(
				await status(
					call(editScreen.actions[name], {
						locals: vol,
						params: { key: 'sound' },
						request: form({ ...mine, note: 'x' })
					})
				),
				name
			).toBe(403);
	});

	it('lists the six jobs and opens an editor for each, 404 for an unknown job', async () => {
		const l = await call(wordsScreen.load, { locals: coord });
		expect(
			l.wordRows.filter((r: { kind: string }) => r.kind === 'jobs').map((r: { id: string }) => r.id)
		).toEqual(JOB_KEYS_ALL.map((k) => `job-${k}`));
		// The old list address forwards, keeping its query, as a 308.
		expect(await status((async () => call(listScreen.load, { locals: coord }))())).toBe(308);
		const e = await call(editScreen.load, { locals: coord, params: { key: 'cam' } });
		expect(e).toMatchObject({ key: 'cam', name: 'Camera', doc: null });
		expect(e.wording).toEqual(defaultJobWording('cam'));
		expect(await status(call(editScreen.load, { locals: coord, params: { key: 'drums' } }))).toBe(
			404
		);
	});

	it('saves a draft, publishes with the note, and shows problems beside fields', async () => {
		const params = { key: 'sound' };
		const none = await call(editScreen.actions.save, {
			locals: coord,
			params,
			request: form({ ...mine, text: '', note: 'x' })
		});
		expect(none.status).toBe(400);
		expect(none.data.problems.map((p: { field: string }) => p.field)).toEqual(['text']);
		const noNote = await call(editScreen.actions.save, {
			locals: coord,
			params,
			request: form({ ...mine, note: '' })
		});
		expect(noNote.data.problems[0].field).toBe('note');

		const draft = await call(editScreen.actions.save, {
			locals: coord,
			params,
			request: form({ ...mine, note: 'First go' })
		});
		expect(draft.message).toMatch(/draft/);
		expect((await getJobWording(env.DB)).sound).toEqual(defaultJobWording('sound'));
		const live = await call(editScreen.actions.save, {
			locals: coord,
			params,
			request: form({ ...mine, note: 'Live now', publish: '1', baseUpdatedAt: draft.updatedAt })
		});
		expect(live.message).toMatch(/Published/);
		expect((await getJobWording(env.DB)).sound).toEqual(mine);
		const doc = (await getBySlug(env.DB, JOB_KIND, 'sound'))!;
		expect((await listRevisions(env.DB, doc.id)).map((r) => r.editedBy)).toContain('Pat');
	});

	it('reports a conflict and keeps the typed words', async () => {
		const params = { key: 'sound' };
		const first = await call(editScreen.actions.save, {
			locals: coord,
			params,
			request: form({ ...mine, note: 'One' })
		});
		const doc = (await getBySlug(env.DB, JOB_KIND, 'sound'))!;
		await saveDraft(
			env.DB,
			doc.id,
			{ title: doc.title, meta: { ...mine, text: 'Jordan edit.' } },
			'Sam',
			new Date(Date.now() + 60_000)
		);
		const r = await call(editScreen.actions.save, {
			locals: coord,
			params,
			request: form({ ...mine, text: 'My words.', note: 'Two', baseUpdatedAt: first.updatedAt })
		});
		expect(r.status).toBe(409);
		expect(r.data.values.text).toBe('My words.');
		expect((await getBySlug(env.DB, JOB_KIND, 'sound'))!.meta.text).toBe('Jordan edit.');
	});
});
