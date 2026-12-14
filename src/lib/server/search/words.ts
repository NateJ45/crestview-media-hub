// The words that mean the same (search_synonyms), edited on /admin/search. Archive, never
// delete; every change is audited.
import { catalog } from '#lib/catalog.js';
import { queryWords, splitWords } from '#lib/search/text.js';
import { audit } from '../db.js';

export const WORD_JOBS = ['sound', 'pp', 'cam', 'stream', 'photo', 'video'] as const;
export const WORD_LIMITS = { words: 8, each: 40, groups: 200 };

export interface WordGroup {
	id: string;
	words: string;
	room: string;
	job: string;
	updatedBy: string;
}

export async function listWordGroups(db: D1Database): Promise<WordGroup[]> {
	const { results } = await db
		.prepare(
			`SELECT id, words, room, job, updated_by AS updatedBy FROM search_synonyms
			 WHERE archived_at IS NULL ORDER BY lower(words)`
		)
		.all<WordGroup>();
	return results;
}

export type WordResult = { ok: true; message: string } | { ok: false; message: string };

export function checkWords(input: {
	words: string;
	room: string;
	job: string;
}): { ok: true; words: string; room: string; job: string } | { ok: false; message: string } {
	const list = [...new Set(splitWords(input.words).map((w) => w.replace(/\s+/g, ' ')))].filter(
		(w) => queryWords(w).length
	);
	if (list.length < 2)
		return { ok: false, message: 'Give at least two words, separated by commas.' };
	if (list.length > WORD_LIMITS.words)
		return { ok: false, message: `Keep it to ${WORD_LIMITS.words} words in one line.` };
	if (list.some((w) => w.length > WORD_LIMITS.each || queryWords(w).length > 3))
		return { ok: false, message: 'Each entry is a word or a short phrase of up to three words.' };
	// Retired places too: older things still sit in them.
	const room = catalog().places.some((p) => p.name === input.room) ? input.room : '';
	const job = (WORD_JOBS as readonly string[]).includes(input.job) ? input.job : '';
	return { ok: true, words: list.join(', '), room, job };
}

export async function saveWordGroup(
	db: D1Database,
	input: { id?: string; words: string; room: string; job: string },
	by: string,
	now = new Date()
): Promise<WordResult> {
	const v = checkWords(input);
	if (!v.ok) return v;
	if (!input.id) {
		const n = await db
			.prepare(`SELECT COUNT(*) AS n FROM search_synonyms WHERE archived_at IS NULL`)
			.first<{ n: number }>();
		if ((n?.n ?? 0) >= WORD_LIMITS.groups)
			return { ok: false, message: 'The list is full. Archive one first.' };
	}
	const id = input.id || crypto.randomUUID();
	await db
		.prepare(
			`INSERT INTO search_synonyms (id, words, room, job, updated_by, updated_at)
			 VALUES (?1, ?2, ?3, ?4, ?5, ?6)
			 ON CONFLICT (id) DO UPDATE SET words = ?2, room = ?3, job = ?4, updated_by = ?5,
			 updated_at = ?6, archived_at = NULL`
		)
		.bind(id, v.words, v.room, v.job, by, now.toISOString())
		.run();
	await audit(db, by, 'search-words', { id, words: v.words, room: v.room, job: v.job });
	return { ok: true, message: 'Saved. Search uses it straight away.' };
}

export async function archiveWordGroup(
	db: D1Database,
	id: string,
	by: string,
	now = new Date()
): Promise<WordResult> {
	await db
		.prepare(`UPDATE search_synonyms SET archived_at = ?2, updated_by = ?3 WHERE id = ?1`)
		.bind(id, now.toISOString(), by)
		.run();
	await audit(db, by, 'search-words-archive', { id });
	return { ok: true, message: 'Archived.' };
}
