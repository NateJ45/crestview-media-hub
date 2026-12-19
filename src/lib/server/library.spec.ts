// The document library over the real migrations (node:sqlite, with FTS5): writes keep the
// search in step, uploads are checked by their bytes, and a coordinator-only document never
// reaches anyone else by any road, including typing its address. Placeholder content only.
import { beforeEach, describe, expect, it } from 'vitest';
import { isHttpError, isRedirect } from '@sveltejs/kit';
import type { AnyRole, Role } from '#lib/capabilities.js';
import { cleanBody, pageOf, sanitiseFileName, snippetOf, type LibraryInput } from '#lib/library.js';
import { recordEntries } from '#lib/library-record.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { docx, zip } from './docx.testutil';
import { pdf } from './pdf.testutil';
import { createGear } from './gear';
import { loadPanicDeck, savePanicCard } from './panic-cards';
import { buildSearchIndex } from './search-sources';
import {
	createLibraryItem,
	getLibraryItem,
	libraryForGear,
	libraryForGuide,
	librarySearchRows,
	listLibrary,
	searchLibrary,
	setLibraryArchived,
	updateLibraryItem
} from './library';
import {
	DOCX_TYPE,
	PPTX_TYPE,
	readText,
	readUpload,
	sniffType,
	storeLibraryFile,
	storedName
} from './library-files';
import { addFromForm, editFromForm } from './library-form';

function memoryBucket() {
	const store = new Map<string, Uint8Array>();
	const meta = (key: string) => ({ size: store.get(key)!.length, httpEtag: `"${key}"` });
	const api = {
		store,
		async put(key: string, body: Uint8Array) {
			store.set(key, body.slice());
		},
		async head(key: string) {
			return store.has(key) ? meta(key) : null;
		},
		async get(key: string, opts?: { range?: { offset: number; length: number } }) {
			const b = store.get(key);
			if (!b) return null;
			const part = opts?.range
				? b.slice(opts.range.offset, opts.range.offset + opts.range.length)
				: b;
			return { ...meta(key), body: new Blob([part as Uint8Array<ArrayBuffer>]).stream() };
		}
	};
	return api as unknown as R2Bucket & { store: Map<string, Uint8Array> };
}

// The routes read `env` from cloudflare:workers; set the adapter's stand-in before they load.
const env: { DB: ReturnType<typeof memoryD1>; MEDIA: ReturnType<typeof memoryBucket> } = {
	DB: null as never,
	MEDIA: null as never
};
(globalThis as { __sveltekit_cloudflare_platform?: unknown }).__sveltekit_cloudflare_platform = {
	env
};
const fileRoute = await import('../../routes/library-file/[id]/+server.js');
const listPage = await import('../../routes/(team)/wiki/library/+page.server.js');
const itemPage = await import('../../routes/(team)/wiki/library/[id]/+page.server.js');
const recordPage = await import('../../routes/(team)/wiki/library/record/+page.server.js');
// The list is a kind of Academy editing now; its load and actions live in academy-editing-route.ts.
const academy = await import('./academy-editing-route.js');
const adminList = { load: academy.documentsLoad, actions: academy.documentActions };
const adminAdd = await import('../../routes/(admin)/admin/wiki/library/add/+page.server.js');
const adminEdit = await import('../../routes/(admin)/admin/wiki/library/[id]/+page.server.js');

let db: ReturnType<typeof memoryD1>;
let bucket: ReturnType<typeof memoryBucket>;
beforeEach(() => {
	db = env.DB = memoryD1();
	bucket = env.MEDIA = memoryBucket();
});

const input = (over: Partial<LibraryInput> = {}): LibraryInput => ({
	title: 'Switcher notes',
	kind: 'procedure',
	room: 'Main Sanctuary',
	jobs: ['stream'],
	dated: '2026-09-30',
	source: 'Sound lead',
	summary: 'How the switcher is set.',
	link: '',
	model: '',
	status: 'current',
	supersededBy: '',
	visibility: 'team',
	gear: [],
	guides: [],
	...over
});

async function add(over: Partial<LibraryInput> = {}, body = '') {
	const r = await createLibraryItem(db, 'Sam', input(over), { body, bodyFrom: 'typed' });
	if (!r.ok) throw new Error(JSON.stringify(r));
	return r.id;
}

const SECRET = 'zebracrossing';
const team = { priv: false };
const coord = { priv: true };

const AS_TEAM = { roles: ['volunteer' as const] };
const AS_COORD = { roles: ['coordinator' as const] };

describe('the words', () => {
	it('keeps file names plain, short and never a path', () => {
		expect(sanitiseFileName('..\\..\\etc/pass wd?.pdf')).toBe('pass wd-.pdf');
		expect(sanitiseFileName('../.hidden')).toBe('hidden');
		expect(sanitiseFileName('"><script>.txt')).not.toMatch(/[<>"]/);
		expect(sanitiseFileName('///')).toBe('document');
		expect(sanitiseFileName(`${'a'.repeat(200)}.docx`)).toMatch(/^a+\.docx$/);
		expect(sanitiseFileName(`${'a'.repeat(200)}.docx`).length).toBe(80);
	});

	it('marks search words without markup, and finds the page', () => {
		const pieces = snippetOf('The <b>SDI</b> cable goes to input one.', ['sdi', 'input'])!;
		expect(pieces.filter((p) => p.hit).map((p) => p.text)).toEqual(['SDI', 'input']);
		expect(pieces.map((p) => p.text).join('')).toContain('<b>SDI</b>');
		expect(snippetOf('Nothing here.', ['sdi'])).toBeNull();
		expect(pageOf('one\ftwo firmware\fthree', ['firmware'])).toBe(2);
		expect(pageOf('firmware', ['firmware'])).toBeNull();
		expect(cleanBody('a\r\nb\u0000\fc')).toBe('a\nb\fc');
	});

	it('refuses bad dates, links, contact details and kinds', async () => {
		const r = await createLibraryItem(
			db,
			'Sam',
			input({ dated: '2026-02-30', link: 'javascript:alert(1)', source: 'a@b.com', kind: 'x' })
		);
		expect(r.ok).toBe(false);
		if (!r.ok && 'problems' in r)
			expect(Object.keys(r.problems).sort()).toEqual(['dated', 'kind', 'link', 'source']);
	});
});

describe('full-text search (FTS5)', () => {
	it('finds words in the title, summary and text, and follows edits and deletes', async () => {
		const id = await add({}, 'Check the SDI cable before the firmware prompt.');
		expect((await searchLibrary(db, AS_TEAM, 'sdi firmware')).map((h) => h.item.id)).toEqual([id]);
		expect((await searchLibrary(db, AS_TEAM, 'switch')).length).toBe(1);
		expect((await searchLibrary(db, AS_TEAM, 'nowhere')).length).toBe(0);
		await updateLibraryItem(db, 'Sam', id, input({ title: 'Mixer notes' }), {
			body: 'Status lights.',
			bodyFrom: 'typed'
		});
		expect(await searchLibrary(db, AS_TEAM, 'firmware')).toEqual([]);
		expect((await searchLibrary(db, AS_TEAM, 'status lights'))[0].snippet.some((p) => p.hit)).toBe(
			true
		);
		db.raw.prepare('DELETE FROM library_items WHERE id = ?').run(id);
		expect((db.raw.prepare('SELECT COUNT(*) n FROM library_fts').get() as { n: number }).n).toBe(0);
	});

	it('takes any typed query safely and ignores accents', async () => {
		await add({ title: 'Café speaker' });
		for (const q of ['"', 'a AND OR (', '*', '-x', 'NEAR('])
			await expect(searchLibrary(db, AS_TEAM, q)).resolves.toBeDefined();
		expect((await searchLibrary(db, AS_TEAM, 'cafe')).length).toBe(1);
	});

	it('puts current documents first and gives the PDF page', async () => {
		const old = await add({ title: 'Camera old', status: 'historical' }, 'camera camera camera');
		const now = await createLibraryItem(db, 'Sam', input({ title: 'Wall mount' }), {
			body: 'cover\fthe camera sits here',
			bodyFrom: 'file',
			file: { key: 'library/x/y/a.pdf', name: 'a.pdf', type: 'application/pdf', size: 1, pages: 2 }
		});
		const hits = await searchLibrary(db, AS_TEAM, 'camera');
		expect(hits.map((h) => h.item.id)).toEqual([now.ok ? now.id : '', old]);
		expect(hits[0].page).toBe(2);
	});
});

describe('files', () => {
	const bytes = (s: string) => new TextEncoder().encode(s);

	it('goes by the bytes, not the name or the browser', async () => {
		expect(await sniffType(bytes('%PDF-1.4 x'), 'x.png')).toBe('application/pdf');
		expect(await sniffType(new Uint8Array([0xff, 0xd8, 0xff, 1]), 'x.pdf')).toBe('image/jpeg');
		expect(await sniffType(docx(['Hello']), 'x.zip')).toBe(DOCX_TYPE);
		expect(await sniffType(bytes('<html><script>1</script>'), 'x.pdf')).toBeNull();
		expect(await sniffType(bytes('MZ\u0000\u0001'), 'x.txt')).toBeNull();
		expect(await sniffType(bytes('plain words'), 'x.txt')).toBe('text/plain');
		expect(await sniffType(bytes('PK\u0003\u0004 not really'), 'x.docx')).toBeNull();
		const slides = zip({
			'ppt/presentation.xml': '<p/>',
			'ppt/slides/slide1.xml': '<a:t>Placeholder slide words</a:t>'
		});
		expect(await sniffType(slides, 'x.pptx')).toBe(PPTX_TYPE);
		expect((await readText(slides, PPTX_TYPE)).text).toBe('Placeholder slide words');
		expect(storedName('evil.html', 'application/pdf')).toBe('evil.html.pdf');
	});

	it('refuses empty, oversized and unknown files', async () => {
		expect((await readUpload(new File([], 'a.pdf'))).ok).toBe(false);
		const big = { size: 26_000_000, name: 'a.pdf' } as File;
		expect(await readUpload(big)).toMatchObject({ ok: false });
		expect((await readUpload(new File(['<svg/>'], 'a.svg'))).ok).toBe(false);
	});

	it('reads the text of a PDF and a Word file, and none from a picture', async () => {
		const p = pdf([{ y: 100, pieces: [{ x: 50, text: 'Placeholder firmware note' }] }]);
		expect((await readText(p, 'application/pdf')).text).toContain('firmware');
		expect((await readText(docx(['Placeholder cable run']), DOCX_TYPE)).text).toContain('cable');
		expect((await readText(new Uint8Array([1, 2]), 'image/png')).text).toBe('');
	});

	it('stores each upload under its own key and never overwrites', async () => {
		const up = { bytes: bytes('one'), name: 'a.txt', type: 'text/plain', pages: 0 };
		const a = await storeLibraryFile(bucket, 'abc', up);
		const b = await storeLibraryFile(bucket, 'abc', up);
		expect(a.key).toMatch(/^library\/abc\/[0-9a-f]{8}\/a\.txt$/);
		expect(a.key).not.toBe(b.key);
		expect(bucket.store.size).toBe(2);
	});
});

describe('the forms', () => {
	const form = (fields: Record<string, string>, file?: File) => {
		const f = new FormData();
		for (const [k, v] of Object.entries(fields)) f.append(k, v);
		if (file) f.append('file', file);
		return f;
	};

	it('adds from a phone with only a file, a kind and a room', async () => {
		const f = form(
			{ kind: 'procedure', room: 'Main Sanctuary' },
			new File([new Uint8Array([0xff, 0xd8, 0xff, 0])], 'image.jpg')
		);
		const r = await addFromForm(env, 'Sam', f, '2026-11-29');
		expect(r).toMatchObject({ ok: true, searchable: false });
		const [doc] = await listLibrary(db, coord);
		expect(doc.title).toBe('Procedure, Main Sanctuary, Nov 29, 2026');
		expect(doc.hasText).toBe(false);
		expect(bucket.store.size).toBe(1);
	});

	it('stores nothing when anything is wrong', async () => {
		const bad = await addFromForm(
			env,
			'Sam',
			form({ kind: 'procedure' }, new File(['<html>'], 'x.pdf')),
			'2026-11-29'
		);
		expect(bad).toMatchObject({ ok: false });
		const none = await addFromForm(env, 'Sam', form({ kind: 'procedure' }), '2026-11-29');
		expect(none).toMatchObject({ ok: false });
		expect(bucket.store.size).toBe(0);
		expect(await listLibrary(db, coord)).toEqual([]);
	});

	it('keeps text read from the file until someone types over it', async () => {
		const file = new File([docx(['original words']) as Uint8Array<ArrayBuffer>], 'a.docx');
		const r = await addFromForm(
			env,
			'Sam',
			form({ kind: 'other', title: 'A' }, file),
			'2026-11-29'
		);
		const id = r.ok ? r.id : '';
		const save = (over: Record<string, string>) =>
			editFromForm(env, 'Sam', id, form({ kind: 'other', title: 'A', ...over }));
		await save({ body: '' });
		expect(await getLibraryItem(db, id, coord)).toMatchObject({
			body: 'original words',
			bodyFrom: 'file'
		});
		await save({ body: 'typed words' });
		expect(await getLibraryItem(db, id, coord)).toMatchObject({
			body: 'typed words',
			bodyFrom: 'typed'
		});
		await save({ body: 'typed words' });
		expect((await getLibraryItem(db, id, coord))!.body).toBe('typed words');
	});

	it('audits changes without the text, and archives instead of deleting', async () => {
		const id = await add({}, SECRET);
		await setLibraryArchived(db, 'Sam', id, true);
		expect(await listLibrary(db, team)).toEqual([]);
		expect(await searchLibrary(db, AS_COORD, SECRET)).toEqual([]);
		expect(await getLibraryItem(db, id, team)).toBeNull();
		expect((await listLibrary(db, { priv: true, archived: true })).length).toBe(1);
		expect(await listLibrary(db, { priv: false, archived: true })).toEqual([]);
		const audit = db.raw.prepare('SELECT action, detail FROM audit').all();
		expect(audit.map((a) => a.action)).toEqual(['library.add', 'library.archive']);
		expect(JSON.stringify(audit)).not.toContain(SECRET);
	});
});

// ---- Who may see what ------------------------------------------------------------------

const locals = (roles: AnyRole[], rota: string | null = 'Pat'): App.Locals =>
	({
		user: roles.length ? { id: 'u1', email: 'pat@example.com', name: 'Pat' } : null,
		rota,
		role: (roles[0] as Role) ?? null,
		roles,
		shared: false,
		onRota: !!rota
	}) as App.Locals;
const VOLUNTEER = locals(['volunteer']);
const COORD = locals(['coordinator'], 'Sam');
// The worship team reads the library since 2026-12-09 (never writes it), so it is no outsider.
const WORSHIP_READERS = [
	locals(['guest', 'worship'], null),
	locals(['guest', 'worshipLead'], null)
];
const OUTSIDERS: App.Locals[] = [];
const OTHERS = [locals(['guest', 'editor'], null), locals(['guest', 'viewer'], null)];

const url = (path: string) => new URL(`https://hub.example${path}`);
const event = (who: App.Locals, path: string, params: Record<string, string> = {}) =>
	({
		locals: who,
		url: url(path),
		params,
		request: new Request(url(path))
	}) as never;

async function status(run: () => unknown): Promise<number> {
	try {
		const r = await run();
		return r instanceof Response ? r.status : 200;
	} catch (e) {
		if (isHttpError(e) || isRedirect(e)) return e.status;
		throw e;
	}
}

describe('visibility', () => {
	let open: string;
	let hidden: string;
	let gearId: string;

	beforeEach(async () => {
		const g = await createGear(db, 'Sam', {
			name: 'Test switcher',
			kind: 'switcher',
			job: 'stream',
			room: 'Main Sanctuary',
			purpose: '',
			guides: [],
			state: 'working',
			notes: ''
		});
		gearId = g.ok ? g.id : '';
		const file = async (title: string, visibility: string, words: string) => {
			const f = new FormData();
			f.append('kind', 'wiring');
			f.append('title', title);
			f.append('room', 'Main Sanctuary');
			f.append('visibility', visibility);
			f.append('gear', gearId);
			f.append('guides', 'stream/setup');
			f.append('file', new File([`${words} 0123456789`], 'notes.txt'));
			const r = await addFromForm(env, 'Sam', f, '2026-11-29');
			if (!r.ok) throw new Error(JSON.stringify(r));
			return r.id;
		};
		open = await file('Open wiring', 'team', 'ordinary cable words');
		hidden = await file('Quiet contract', 'coordinators', SECRET);
		// The open document points at the hidden one as its replacement.
		await updateLibraryItem(
			db,
			'Sam',
			open,
			input({
				title: 'Open wiring',
				kind: 'wiring',
				status: 'superseded',
				supersededBy: hidden,
				gear: [gearId],
				guides: ['stream/setup']
			})
		);
	});

	const leaks = (v: unknown) => {
		const s = JSON.stringify(v);
		return s.includes(SECRET) || s.includes('Quiet contract') || s.includes(hidden);
	};

	it('never gives a volunteer a leader document by any read', async () => {
		expect((await listLibrary(db, team)).map((d) => d.id)).toEqual([open]);
		expect(await searchLibrary(db, AS_TEAM, SECRET)).toEqual([]);
		expect(await searchLibrary(db, AS_TEAM, 'contract')).toEqual([]);
		expect(await getLibraryItem(db, hidden, team)).toBeNull();
		expect((await libraryForGear(db, gearId, team)).length).toBe(1);
		expect((await libraryForGuide(db, 'stream/setup', team)).length).toBe(1);
		expect((await searchLibrary(db, AS_COORD, SECRET)).map((h) => h.item.id)).toEqual([hidden]);
	});

	it('keeps it out of a volunteer palette and puts it in a leader one', async () => {
		const index = (roles: AnyRole[], rota: string) =>
			buildSearchIndex(db, { roles, rota, today: '2026-11-29' });
		const volunteer = await index(['volunteer'], 'Pat');
		const mine = volunteer.items.filter((i) => i.kind === 'document');
		expect(mine.map((i) => i.title)).toEqual(['Open wiring']);
		// A document that is not current says so under its title.
		expect(mine[0].where).toContain('SUPERSEDED');
		expect(mine[0].text).toContain('Test switcher');
		expect(volunteer.items.filter((i) => JSON.stringify(i).includes(SECRET))).toEqual([]);
		expect(JSON.stringify(volunteer)).not.toContain('Quiet contract');
		const sam = await index(['coordinator'], 'Sam');
		expect(sam.items.filter((i) => i.kind === 'document').length).toBe(2);
		for (const who of [['guest', 'editor']] as AnyRole[][]) {
			const other = await buildSearchIndex(db, { roles: who, rota: null, today: '2026-11-29' });
			expect(other.items.filter((i) => i.href.startsWith('/wiki/library'))).toEqual([]);
		}
	});

	it('answers a typed address the same as one that is not there', async () => {
		const get = (who: App.Locals, id: string) =>
			status(() => fileRoute.GET(event(who, `/library-file/${id}`, { id })));
		expect(await get(VOLUNTEER, hidden)).toBe(404);
		expect(await get(VOLUNTEER, 'zzzzzzzzzzzz')).toBe(404);
		expect(await get(VOLUNTEER, open)).toBe(200);
		expect(await get(COORD, hidden)).toBe(200);
		expect(await get(locals([], null), open)).toBe(303);
		for (const who of WORSHIP_READERS) expect(await get(who, open)).toBe(200);
		for (const who of [...OUTSIDERS, ...OTHERS]) {
			expect(await get(who, open)).toBe(403);
			expect(await status(() => listPage.load(event(who, '/wiki/library')))).toBe(403);
			expect(
				await status(() => itemPage.load(event(who, `/wiki/library/${open}`, { id: open })))
			).toBe(403);
			expect(await status(() => recordPage.load(event(who, '/wiki/library/record')))).toBe(403);
		}
		expect(await status(() => itemPage.load(event(VOLUNTEER, `/x`, { id: hidden })))).toBe(404);
	});

	it('keeps it out of a volunteer page, search, replacement link and record', async () => {
		const list = await listPage.load(event(VOLUNTEER, `/wiki/library?q=${SECRET}`));
		expect(leaks({ ...(list as object), q: '' })).toBe(false);
		const item = (await itemPage.load(event(VOLUNTEER, '/x', { id: open }))) as {
			replacedBy: unknown;
		};
		expect(item.replacedBy).toBeNull();
		// The pointer itself is an id with nothing behind it for this person.
		expect(JSON.stringify(item)).not.toContain('Quiet contract');
		expect(leaks(await recordPage.load(event(VOLUNTEER, `/x?gear=${gearId}`)))).toBe(false);
		expect(leaks(await recordPage.load(event(VOLUNTEER, '/x?room=Main%20Sanctuary')))).toBe(false);
		const sam = (await itemPage.load(event(COORD, '/x', { id: open }))) as {
			replacedBy: { title: string };
		};
		expect(sam.replacedBy.title).toBe('Quiet contract');
	});

	it('refuses every leader page and action to the team', async () => {
		const post = (who: App.Locals, id = hidden) =>
			({
				locals: who,
				url: url('/admin/wiki/library'),
				params: { id },
				request: new Request(url('/admin/wiki/library'), { method: 'POST', body: new FormData() })
			}) as never;
		for (const who of [VOLUNTEER, ...OUTSIDERS, ...OTHERS]) {
			expect(await status(() => adminList.load(event(who, '/admin/wiki/library')))).toBe(403);
			expect(await status(() => adminAdd.load(event(who, '/admin/wiki/library/add')))).toBe(403);
			expect(await status(() => adminEdit.load(event(who, '/x', { id: hidden })))).toBe(403);
			expect(await status(() => adminList.actions!.unarchive(post(who)))).toBe(403);
			expect(await status(() => adminAdd.actions!.save(post(who)))).toBe(403);
			expect(await status(() => adminEdit.actions!.save(post(who)))).toBe(403);
			expect(await status(() => adminEdit.actions!.archive(post(who)))).toBe(403);
		}
	});

	it('sends a file privately, by range, as what it is', async () => {
		const call = (range?: string, query = '') =>
			fileRoute.GET({
				locals: VOLUNTEER,
				url: url(`/library-file/${open}${query}`),
				params: { id: open },
				request: new Request(url('/x'), range ? { headers: { range } } : undefined)
			} as never) as Promise<Response>;
		const all = await call();
		expect(all.headers.get('cache-control')).toBe('private, max-age=300');
		expect(all.headers.get('content-type')).toBe('text/plain; charset=utf-8');
		expect(all.headers.get('x-content-type-options')).toBe('nosniff');
		expect(all.headers.get('content-disposition')).toBe('inline; filename="notes.txt"');
		const part = await call('bytes=0-7');
		expect(part.status).toBe(206);
		expect(await part.text()).toBe('ordinary');
		expect((await call(undefined, '?download')).headers.get('content-disposition')).toMatch(
			/^attachment/
		);
	});

	it('never shows a leader document on a help card', async () => {
		const saved = await savePanicCard(db, 'Sam', null, {
			title: 'Screen is black',
			job: 'stream',
			tries: [{ text: 'Look at the switcher', guide: '' }],
			grab: 'The leader',
			gear: [],
			fallback: 'Carry on without it.',
			docs: [open, hidden]
		});
		expect(saved.ok).toBe(true);
		const deck = await loadPanicDeck(db);
		const card = deck.cards.find((c) => c.title === 'Screen is black')!;
		expect(card.docs).toEqual([{ id: open, title: 'Open wiring', old: true }]);
		expect(leaks(deck)).toBe(false);
	});
});

describe('the search seam', () => {
	it('filters, and gives nothing to someone without library.read', async () => {
		await add({ title: 'Camera one', room: 'Main Sanctuary' });
		await add({ title: 'Camera two', room: 'Middle Sanctuary', status: 'historical' });
		const titles = async (filters: Parameters<typeof searchLibrary>[3]) =>
			(await searchLibrary(db, AS_TEAM, 'camera', filters)).map((h) => h.item.title);
		expect(await titles({ room: 'Middle Sanctuary' })).toEqual(['Camera two']);
		expect(await titles({ status: 'current' })).toEqual(['Camera one']);
		expect(await titles({ limit: 1 })).toEqual(['Camera one']);
		expect(await searchLibrary(db, { roles: ['guest', 'editor'] }, 'camera')).toEqual([]);
	});

	it('hands an indexer a row per document and per PDF page, marked with who may see it', async () => {
		const pdfDoc = await createLibraryItem(db, 'Sam', input({ title: 'Two pages' }), {
			body: 'first words\fsecond words',
			bodyFrom: 'file',
			file: { key: 'library/x/y/a.pdf', name: 'a.pdf', type: 'application/pdf', size: 1, pages: 2 }
		});
		const id = pdfDoc.ok ? pdfDoc.id : '';
		const secret = await add({ title: 'Quiet', visibility: 'coordinators' }, 'typed words');
		const archived = await add({ title: 'Gone' });
		await setLibraryArchived(db, 'Sam', archived, true);
		const rows = await librarySearchRows(db);
		expect(rows.map((r) => r.id).sort()).toEqual([id, `${id}:p1`, `${id}:p2`, secret].sort());
		expect(rows.find((r) => r.id === `${id}:p2`)).toMatchObject({
			kind: 'library',
			body: 'second words',
			link: `/wiki/library/${id}?page=2`,
			capability: 'library.read'
		});
		expect(rows.find((r) => r.id === id)!.body).not.toContain('first words');
		expect(rows.find((r) => r.id === secret)).toMatchObject({ capability: 'library.manage' });
		expect(rows.find((r) => r.id === secret)!.body).toContain('typed words');
	});
});

describe('record of changes', () => {
	it('lists documents, notes and faults newest first', async () => {
		await add({ title: 'A note', dated: '2026-10' });
		const docs = await listLibrary(db, team);
		const entries = recordEntries(docs, [
			{
				id: 'f1',
				gearId: 'abc234',
				gearName: 'Test switcher',
				what: 'No picture',
				happenedAt: '2026-11-01T10:00',
				state: 'fixed'
			}
		]);
		expect(entries.map((e) => [e.kind, e.title])).toEqual([
			['fault', 'No picture'],
			['note', 'A note']
		]);
		expect(entries[0].meta).not.toContain('reported by');
	});
});
