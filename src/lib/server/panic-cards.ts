// Panic cards: `documents` rows of kind 'panic' over the code drafts (#lib/panic.js).
// A slug with no document shows its draft, marked "Draft to check"; the first save makes the
// document. An archived document hides the card (a draft too). Routes check `gear.read` to
// read and `panic.edit` to write, and pass the rota name as `by`.
import {
	cleanPanic,
	isPanicSlug,
	PANIC_DRAFTS,
	PANIC_KIND,
	panicFromDoc,
	panicSlug,
	sortForJobs,
	type PanicCardView,
	type PanicContent,
	type PanicDeck,
	type PanicProblems
} from '#lib/panic.js';
import type { GearJob } from '#lib/gear.js';
import { traceHref } from '#lib/gear-map.js';
import { mapLinksFor } from './gear-maps.js';
import { JOBS } from '#lib/team.js';
import { sundaysFor, audit } from './db.js';
import {
	archive,
	createDocument,
	getBySlug,
	listDocuments,
	publish,
	saveDraft,
	unarchive,
	type Doc
} from './documents.js';
import { listGear } from './gear.js';
import { listLibrary } from './library.js';
import { listPages } from './wiki.js';

export interface PanicRecord extends PanicContent {
	slug: string;
	/** No coordinator has saved it yet. */
	draft: boolean;
	archived: boolean;
	updatedBy: string | null;
	updatedAt: string | null;
}

function fromDoc(d: Doc): PanicRecord | null {
	// Readers see the published copy; a save publishes in the same step.
	const content = d.published
		? panicFromDoc(d.published.title, d.published.meta)
		: panicFromDoc(d.title, d.meta);
	if (!content) return null;
	return {
		...content,
		slug: d.slug,
		draft: false,
		archived: d.status === 'archived',
		updatedBy: d.updatedBy,
		updatedAt: d.updatedAt
	};
}

/** Every card, drafts first in their own order, then the ones coordinators added. */
export async function listPanicRecords(db: D1Database): Promise<PanicRecord[]> {
	const docs = await listDocuments(db, PANIC_KIND, { includeArchived: true });
	const bySlug = new Map(docs.map((d) => [d.slug, d]));
	const out: PanicRecord[] = [];
	for (const draft of PANIC_DRAFTS) {
		const d = bySlug.get(draft.slug);
		const saved = d ? fromDoc(d) : null;
		bySlug.delete(draft.slug);
		out.push(
			saved ?? {
				...draft,
				draft: true,
				archived: d?.status === 'archived',
				updatedBy: null,
				updatedAt: null
			}
		);
	}
	const added = [...bySlug.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
	for (const d of added) {
		const r = fromDoc(d);
		if (r) out.push(r);
	}
	return out;
}

export async function getPanicRecord(db: D1Database, slug: string): Promise<PanicRecord | null> {
	return (await listPanicRecords(db)).find((c) => c.slug === slug) ?? null;
}

/** Looks up guide titles and gear names; a guide or item that has gone is simply left out. */
export async function toViews(db: D1Database, records: PanicRecord[]): Promise<PanicCardView[]> {
	const [pages, gear, library] = await Promise.all([
		listPages(db),
		listGear(db),
		// Cards are read by volunteers: only documents the whole team may open, always.
		records.some((c) => c.docs?.length) ? listLibrary(db, { priv: false }) : []
	]);
	const documents = new Map(library.map((d) => [d.id, d]));
	const guides = new Map(pages.map((p) => [p.slug, p.title]));
	const items = new Map(gear.map((g) => [g.id, g]));
	const onMap = await mapLinksFor(
		db,
		records.flatMap((c) => c.gear)
	);
	return records.map((c) => ({
		slug: c.slug,
		title: c.title,
		job: c.job,
		draft: c.draft,
		tries: c.tries.map((t) => ({
			text: t.text,
			guide: guides.has(t.guide) ? { slug: t.guide, title: guides.get(t.guide)! } : null
		})),
		grab: c.grab,
		gear: c.gear.flatMap((id) => {
			const g = items.get(id);
			const m = onMap[id];
			return g
				? [
						{
							id: g.id,
							name: g.name,
							room: g.room,
							state: g.state,
							...(m ? { map: traceHref(m.map, m.box) } : {})
						}
					]
				: [];
		}),
		fallback: c.fallback,
		docs: (c.docs ?? []).flatMap((id) => {
			const d = documents.get(id);
			return d ? [{ id: d.id, title: d.title, old: d.status !== 'current' }] : [];
		})
	}));
}

/**
 * The one loader for `PanicCards` (docs/DESIGN.md "Panic cards"): the live cards with the
 * given jobs' cards first. Call it after `requireCan(locals, 'gear.read', url)`.
 */
export async function loadPanicDeck(
	db: D1Database,
	opts: { jobs?: GearJob[] } = {}
): Promise<PanicDeck> {
	const jobs = opts.jobs ?? [];
	const live = (await listPanicRecords(db)).filter((c) => !c.archived);
	return { jobs, cards: sortForJobs(await toViews(db, live), jobs) };
}

/**
 * The first live help card that names each of these gear items, by gear id, for the map's "Find
 * the fault" list ("Show the card"). Titles and slugs only; archived cards never show.
 */
export async function cardsForGear(
	db: D1Database,
	gearIds: string[]
): Promise<Record<string, { slug: string; title: string }>> {
	const want = new Set(gearIds);
	const out: Record<string, { slug: string; title: string }> = {};
	if (!want.size) return out;
	for (const c of await listPanicRecords(db)) {
		if (c.archived) continue;
		for (const g of c.gear) if (want.has(g) && !out[g]) out[g] = { slug: c.slug, title: c.title };
	}
	return out;
}

/** The jobs on this person's next Sunday with a job (today counts). */
export async function viewerJobs(
	db: D1Database,
	rota: string | null,
	today: string
): Promise<GearJob[]> {
	if (!rota) return [];
	const rows = await sundaysFor(db, rota, today, 8);
	const next = rows.find((r) => r.jobs.length > 0 && !r.away);
	return [...new Set((next?.jobs ?? []).map((slot) => JOBS[slot].tone as GearJob))];
}

export type PanicWrite =
	| { ok: true; slug: string }
	| { ok: false; problems: PanicProblems }
	| { ok: false; message: string };

const metaOf = (c: PanicContent) => ({
	job: c.job,
	tries: c.tries,
	grab: c.grab,
	gear: c.gear,
	fallback: c.fallback,
	...(c.docs?.length ? { docs: c.docs } : {})
});

const CHANGED = 'Someone else saved this card while you were writing. Reload to see theirs.';

/**
 * Saves a card and puts it live in one step. `slug` null = a new card. `expected` is the
 * updatedAt the editor opened ('' for a draft nobody has saved).
 */
export async function savePanicCard(
	db: D1Database,
	by: string,
	slug: string | null,
	input: PanicContent,
	expected = '',
	now = new Date()
): Promise<PanicWrite> {
	const r = cleanPanic(input);
	if (!r.ok) return { ok: false, problems: r.problems };
	const content = r.value;
	let target = slug ?? panicSlug(content.title);
	if (!isPanicSlug(target)) return { ok: false, problems: { title: 'Use some letters.' } };
	if (!slug) {
		const taken = new Set((await listPanicRecords(db)).map((c) => c.slug));
		const base = target.slice(0, 56);
		for (let n = 2; taken.has(target); n++) target = `${base}-${n}`;
	}
	const existing = await getBySlug(db, PANIC_KIND, target);
	if (slug && !existing && !PANIC_DRAFTS.some((d) => d.slug === slug))
		return { ok: false, message: 'That card is not there any more.' };
	let id: string;
	if (existing) {
		if (existing.status === 'archived')
			return { ok: false, message: 'That card is in the archive. Bring it back first.' };
		if (existing.updatedAt !== expected) return { ok: false, message: CHANGED };
		const saved = await saveDraft(
			db,
			existing.id,
			{ title: content.title, meta: metaOf(content), expectedUpdatedAt: expected },
			by,
			now
		);
		if (!saved.ok) return { ok: false, message: CHANGED };
		id = saved.doc.id;
	} else {
		const made = await createDocument(
			db,
			{ kind: PANIC_KIND, slug: target, title: content.title, meta: metaOf(content) },
			by,
			now
		);
		if (!made.ok) return { ok: false, message: CHANGED };
		id = made.doc.id;
	}
	await publish(db, id, by, '', now);
	await audit(db, by, 'panic.save', { slug: target });
	return { ok: true, slug: target };
}

/** Takes a card off the operators' list, or brings it back. Nothing is deleted. */
export async function setPanicArchived(
	db: D1Database,
	by: string,
	slug: string,
	archived: boolean,
	now = new Date()
): Promise<boolean> {
	let doc = await getBySlug(db, PANIC_KIND, slug);
	if (!doc) {
		// Archiving an untouched draft first writes it down, so there is something to archive.
		const draft = PANIC_DRAFTS.find((d) => d.slug === slug);
		if (!draft || !archived) return false;
		const made = await createDocument(
			db,
			{ kind: PANIC_KIND, slug, title: draft.title, meta: metaOf(draft) },
			by,
			now
		);
		if (!made.ok) return false;
		doc = made.doc;
	}
	const r = archived ? await archive(db, doc.id, by, now) : await unarchive(db, doc.id, by, now);
	if (!r.ok) return false;
	await audit(db, by, archived ? 'panic.archive' : 'panic.unarchive', { slug });
	return true;
}
