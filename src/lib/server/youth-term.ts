// The youth account's end-of-term review over D1 (docs/REFERENCE.md "Social desk", youth account). The
// written part is a `documents` row (kind `youth-term`, slug the term), saved and published in
// one go with every revision kept; the numbers are counted from the youth cards each time and
// never stored. Counts only: no list of who made what, no ranking of students, nothing red.
// Routes call requireYouthOn and requireCan(locals, 'social.youth.oversee') first.
import { createDocument, getBySlug, publish, saveDraft } from './documents.js';
import { TAKEDOWN_REASONS } from '#lib/social-youth.js';
import { TERM_KIND, termWordsOf, type Term, type TermWords } from '#lib/youth-term.js';

export interface TermFacts {
	/** Youth posts marked Posted in the term. */
	posted: number;
	/** How many different people made them (a count, never who). */
	makers: number;
	/** Posts taken down in the term, by reason, in the short list's order (zeros left out). */
	takenDown: { key: string; label: string; count: number }[];
	/** All taken down in the term. */
	takenDownTotal: number;
}

const inTerm = (col: string) => `substr(${col}, 1, 10) BETWEEN ? AND ?`;

export async function termFacts(db: D1Database, t: Term): Promise<TermFacts> {
	const [posted, down] = await Promise.all([
		db
			.prepare(
				`SELECT COUNT(*) AS n, COUNT(DISTINCT maker) AS makers FROM social_posts
				 WHERE account = 'youth' AND posted_at IS NOT NULL AND ${inTerm('posted_at')}`
			)
			.bind(t.from, t.to)
			.first<{ n: number; makers: number }>(),
		db
			.prepare(
				`SELECT taken_down_reason AS reason, COUNT(*) AS n FROM social_posts
				 WHERE account = 'youth' AND taken_down_at IS NOT NULL AND ${inTerm('taken_down_at')}
				 GROUP BY taken_down_reason`
			)
			.bind(t.from, t.to)
			.all<{ reason: string | null; n: number }>()
	]);
	const by = new Map(down.results.map((r) => [r.reason ?? 'other', r.n]));
	const known = new Set<string>(TAKEDOWN_REASONS.map((r) => r.key));
	// A reason no longer on the short list counts as "Something else".
	let stray = 0;
	for (const [k, n] of by) if (!known.has(k)) stray += n;
	const takenDown = TAKEDOWN_REASONS.map((r) => ({
		key: r.key,
		label: r.label,
		count: (by.get(r.key) ?? 0) + (r.key === 'other' ? stray : 0)
	})).filter((r) => r.count > 0);
	return {
		posted: posted?.n ?? 0,
		makers: posted?.makers ?? 0,
		takenDown,
		takenDownTotal: takenDown.reduce((n, r) => n + r.count, 0)
	};
}

export interface TermReview {
	words: TermWords;
	saved: { by: string; at: string } | null;
}

export async function getTermReview(db: D1Database, t: Term): Promise<TermReview> {
	const d = await getBySlug(db, TERM_KIND, t.slug);
	if (!d || d.status === 'archived') return { words: termWordsOf(null), saved: null };
	return { words: termWordsOf(d.meta), saved: { by: d.updatedBy, at: d.updatedAt } };
}

/** Save the written part (saved and published together: there is no separate draft). */
export async function saveTermReview(
	db: D1Database,
	t: Term,
	words: TermWords,
	by: string,
	now = new Date()
): Promise<{ ok: true } | { ok: false; problem: string }> {
	const content = { title: `Youth account, ${t.words}`, body: '', meta: { ...words } };
	const cur = await getBySlug(db, TERM_KIND, t.slug);
	const r = cur
		? await saveDraft(db, cur.id, content, by, now)
		: await createDocument(db, { ...content, kind: TERM_KIND, slug: t.slug }, by, now);
	if (!r.ok) return { ok: false, problem: r.problem };
	const p = await publish(db, r.doc.id, by, '', now);
	return p.ok ? { ok: true } : { ok: false, problem: p.problem };
}
