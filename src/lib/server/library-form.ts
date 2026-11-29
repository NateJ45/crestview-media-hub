// What the coordinators' add and edit forms do with what was sent: check the words, check the
// file by its bytes, store it, save the row. Routes check `library.manage` first and pass the
// rota name as `by`. Nothing is stored when anything is wrong.
import {
	cleanBody,
	cleanLibraryInput,
	datedWords,
	LIBRARY_KIND_WORDS,
	LIBRARY_KINDS,
	type LibraryInput,
	type LibraryKind,
	type LibraryProblems
} from '#lib/library.js';
import {
	createLibraryItem,
	getLibraryItem,
	newLibraryId,
	updateLibraryItem,
	type LibraryExtra
} from './library.js';
import { readUpload, storeLibraryFile, type Upload } from './library-files.js';

export interface LibraryEnv {
	DB: D1Database;
	MEDIA: R2Bucket;
}

export function libraryInput(f: FormData): LibraryInput {
	const field = (k: string) => String(f.get(k) ?? '');
	return {
		title: field('title'),
		kind: field('kind'),
		room: field('room'),
		jobs: f.getAll('jobs').map(String),
		dated: field('dated'),
		source: field('source'),
		summary: field('summary'),
		link: field('link'),
		model: field('model'),
		status: field('status') || 'current',
		supersededBy: field('supersededBy'),
		visibility: field('visibility') || 'team',
		gear: f.getAll('gear').map(String),
		guides: f.getAll('guides').map(String)
	};
}

export type SaveResult =
	| { ok: true; id: string; title: string; searchable: boolean }
	| { ok: false; problems: LibraryProblems }
	| { ok: false; missing: true };

/** The camera button and the file button share the name: the one that was used. */
const sentFile = (f: FormData): File | null =>
	f.getAll('file').find((v): v is File => v instanceof File && v.size > 0) ?? null;

/** The quick add may leave the title and date empty: name it after what and where. */
function withDefaults(input: LibraryInput, today: string): LibraryInput {
	const dated = input.dated.trim() || today;
	const kind = LIBRARY_KINDS.includes(input.kind as LibraryKind)
		? LIBRARY_KIND_WORDS[input.kind as LibraryKind]
		: 'Document';
	const title =
		input.title.trim() || [kind, input.room.trim(), datedWords(dated)].filter(Boolean).join(', ');
	return { ...input, title, dated };
}

export async function addFromForm(
	env: LibraryEnv,
	by: string,
	f: FormData,
	today: string
): Promise<SaveResult> {
	const input = withDefaults(libraryInput(f), today);
	const typed = cleanBody(String(f.get('body') ?? ''));
	const clean = cleanLibraryInput(input);
	const problems: LibraryProblems = clean.ok ? {} : { ...clean.problems };
	const file = sentFile(f);
	let up: Upload | null = null;
	if (file) {
		up = await readUpload(file);
		if (!up.ok) problems.file = up.problem;
	} else if (!input.link.trim() && !typed) {
		problems.file = 'Choose a file or a photo, paste a link, or type what it says.';
	}
	if (Object.keys(problems).length) return { ok: false, problems };

	const id = newLibraryId();
	const extra: LibraryExtra = {
		id,
		body: typed || (up?.ok ? up.text : ''),
		bodyFrom: typed ? 'typed' : 'file'
	};
	if (up?.ok) extra.file = await storeLibraryFile(env.MEDIA, id, up);
	const r = await createLibraryItem(env.DB, by, input, extra);
	if (!r.ok) return r;
	return { ok: true, id, title: input.title.trim(), searchable: !!extra.body?.trim() };
}

export async function editFromForm(
	env: LibraryEnv,
	by: string,
	id: string,
	f: FormData
): Promise<SaveResult> {
	const before = await getLibraryItem(env.DB, id, { priv: true });
	if (!before || before.archivedAt) return { ok: false, missing: true };
	const input = libraryInput(f);
	const clean = cleanLibraryInput(input);
	const problems: LibraryProblems = clean.ok ? {} : { ...clean.problems };
	const file = sentFile(f);
	let up: Upload | null = null;
	if (file) {
		up = await readUpload(file);
		if (!up.ok) problems.file = up.problem;
	}
	if (Object.keys(problems).length) return { ok: false, problems };

	const extra: LibraryExtra = {};
	const typed = cleanBody(String(f.get('body') ?? ''));
	// The box starts with the typed text, and empty for text that was read from the file.
	const boxStart = before.bodyFrom === 'typed' ? cleanBody(before.body) : '';
	if (typed !== boxStart) {
		extra.body = typed || (up?.ok ? up.text : '');
		extra.bodyFrom = typed ? 'typed' : 'file';
	} else if (up?.ok && before.bodyFrom !== 'typed') {
		extra.body = up.text;
		extra.bodyFrom = 'file';
	}
	if (up?.ok) extra.file = await storeLibraryFile(env.MEDIA, id, up);
	const r = await updateLibraryItem(env.DB, by, id, input, extra);
	if (!r.ok) return r;
	const searchable = extra.body !== undefined ? !!extra.body.trim() : before.hasText;
	return { ok: true, id, title: input.title.trim(), searchable };
}
