// Team news on the server: who an item is for, what a person sees, the "New" marker, and the
// pinned items the Wednesday email carries. Announcements are `documents` rows (kind
// `announcement`), so drafts, revisions, restore and archive come from documents.ts; this
// file only reads them. Nothing here sends anything.
import {
	ANNOUNCEMENT_KIND,
	fitsReader,
	isAudience,
	isPinned,
	newSlug,
	readAnnouncementMeta,
	sortNews,
	type Audience,
	type NewsItem,
	type Reader
} from '#lib/announcements.js';
import { can, type AnyRole } from '#lib/capabilities.js';
import { addDays, listPeople, listTraining, servicesInRange } from './db.js';
import { createDocument, listDocuments, type DocResult } from './documents.js';
import { jobsOf } from '#lib/team.js';

const JOB_COLUMNS = [
	['camera', 'Camera'],
	['sound', 'Sound'],
	['pro', 'ProPresenter'],
	['stream', 'Stream']
] as const;

/**
 * The jobs and services a person does: jobs from the coming four months of the rota copy and
 * from the Training tab (anything but "Not trained"), services from the Roster's "Services"
 * answer and from the jobs they hold.
 */
export async function readerFor(
	db: D1Database,
	rota: string | null,
	roles: readonly AnyRole[],
	today: string
): Promise<Reader> {
	const seesAll = can(roles, 'news.edit');
	const jobs = new Set<string>();
	const services = new Set<string>();
	// Worship news: worship roles, coordinators and admins (news editors see everything anyway).
	const worship = can(roles, 'worship.enter');
	// Someone off the rota (a worship guest) has no jobs, and their name must never borrow a
	// Roster person's jobs, so the rota is not read for them.
	if (!rota || seesAll || roles.includes('guest')) return { seesAll, jobs, services, worship };
	const [rows, people, training] = await Promise.all([
		servicesInRange(db, today, addDays(today, 120)),
		listPeople(db),
		listTraining(db)
	]);
	for (const row of rows)
		for (const j of jobsOf(row, rota)) {
			jobs.add(j.role);
			services.add(j.service);
		}
	const me = people.find((p) => p.rota === rota);
	const said = (me?.services ?? '').toLowerCase();
	if (said.includes('both') || said.includes('trad')) services.add('Traditional');
	if (said.includes('both') || said.includes('cont')) services.add('Contemporary');
	const names = new Set([rota, me?.full].filter(Boolean).map((n) => n!.trim().toLowerCase()));
	const t = training.find((x) => names.has(x.name.trim().toLowerCase()));
	if (t)
		for (const [col, job] of JOB_COLUMNS) {
			const v = (t[col] ?? '').trim().toLowerCase();
			if (v && v !== 'not trained') jobs.add(job);
		}
	return { seesAll, jobs, services, worship };
}

export async function lastSeen(db: D1Database, rota: string): Promise<string | null> {
	const r = await db
		.prepare(`SELECT seen_at FROM news_seen WHERE rota = ?`)
		.bind(rota)
		.first<{ seen_at: string }>();
	return r?.seen_at ?? null;
}

/** Opening Team news clears the "New" marker. Only ever moves forward. */
export async function markSeen(db: D1Database, rota: string, now = new Date()): Promise<void> {
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO news_seen (rota, seen_at) VALUES (?, ?)
			 ON CONFLICT (rota) DO UPDATE SET seen_at = excluded.seen_at WHERE excluded.seen_at > news_seen.seen_at`
		)
		.bind(rota, at)
		.run();
}

/** Every published item (live copy only), unfiltered. */
async function published(db: D1Database, today: string, seenAt: string | null) {
	const docs = await listDocuments(db, ANNOUNCEMENT_KIND);
	const out: NewsItem[] = [];
	for (const d of docs) {
		if (d.status !== 'published' || !d.published) continue;
		const m = readAnnouncementMeta(d.published.meta);
		out.push({
			slug: d.slug,
			title: d.published.title,
			body: d.published.body,
			audience: m.audience,
			pinned: isPinned(m, today),
			pinUntil: m.pinUntil,
			publishedAt: d.published.at,
			by: d.published.by,
			unread: !!seenAt ? d.published.at > seenAt : true
		});
	}
	return sortNews(out);
}

/** What one person sees on My Sundays and Team news, pinned first then newest. */
export async function newsFor(
	db: D1Database,
	reader: Reader,
	rota: string | null,
	today: string
): Promise<NewsItem[]> {
	const seenAt = rota ? await lastSeen(db, rota) : null;
	return (await published(db, today, seenAt)).filter((n) => fitsReader(n.audience, reader));
}

/** My Sundays' Team news card: the first three items, how many in all and how many are new. */
export async function newsCard(
	db: D1Database,
	rota: string,
	roles: readonly AnyRole[],
	today: string
): Promise<{
	items: Pick<NewsItem, 'slug' | 'title' | 'pinned' | 'unread' | 'publishedAt'>[];
	total: number;
	unread: number;
}> {
	const all = await newsFor(db, await readerFor(db, rota, roles, today), rota, today);
	return {
		items: all.slice(0, 3).map(({ slug, title, pinned, unread, publishedAt }) => ({
			slug,
			title,
			pinned,
			unread,
			publishedAt
		})),
		total: all.length,
		unread: all.filter((n) => n.unread).length
	};
}

/** The pinned items a person's Wednesday email lists (titles and links only), at most 3. */
export async function pinnedForEmail(
	db: D1Database,
	reader: Reader,
	today: string
): Promise<Pick<NewsItem, 'slug' | 'title'>[]> {
	return (await published(db, today, null))
		.filter((n) => n.pinned && fitsReader(n.audience, reader))
		.slice(0, 3)
		.map((n) => ({ slug: n.slug, title: n.title }));
}

/** For the hub search: live items, title and body, linked at /my/news#<slug>. */
export async function listForSearch(
	db: D1Database,
	today: string
): Promise<{ slug: string; title: string; body: string; audience: string; updatedAt: string }[]> {
	return (await published(db, today, null)).map((n) => ({
		slug: n.slug,
		title: n.title,
		body: n.body,
		audience: n.audience,
		updatedAt: n.publishedAt
	}));
}

// ---------- writing (the /admin/news actions; every caller checks 'news.edit' first) ----------

export interface AnnouncementInput {
	title: string;
	body: string;
	audience: string;
	pinUntil: string;
}

/** Words for the editor when the input cannot be saved, or null when it is fine. */
export function checkAnnouncement(
	v: AnnouncementInput,
	today: string
): { field: 'title' | 'audience' | 'pinUntil'; message: string } | null {
	if (!v.title.trim()) return { field: 'title', message: 'Give it a short title.' };
	if (v.title.trim().length > 120)
		return { field: 'title', message: 'Keep the title under 120 letters.' };
	if (!isAudience(v.audience)) return { field: 'audience', message: 'Choose who it is for.' };
	if (v.pinUntil) {
		if (!/^\d{4}-\d{2}-\d{2}$/.test(v.pinUntil))
			return { field: 'pinUntil', message: 'Pick a date, or leave it empty.' };
		if (v.pinUntil < today)
			return {
				field: 'pinUntil',
				message: 'That day has passed. Pick a later date, or leave it empty.'
			};
	}
	return null;
}

export const announcementMeta = (v: AnnouncementInput) => ({
	audience: v.audience,
	pinUntil: v.pinUntil || null
});

/** A new draft with a fresh slug (tries again on the rare slug clash). */
export async function createAnnouncement(
	db: D1Database,
	title: string,
	by: string,
	now = new Date(),
	audience: Audience = 'all'
): Promise<DocResult> {
	let r: DocResult = { ok: false, problem: 'slug-taken' };
	for (let i = 0; i < 3 && !r.ok && r.problem === 'slug-taken'; i++) {
		r = await createDocument(
			db,
			{
				kind: ANNOUNCEMENT_KIND,
				slug: newSlug(),
				title: title.trim(),
				body: '',
				meta: { audience, pinUntil: null }
			},
			by,
			now
		);
	}
	return r;
}
