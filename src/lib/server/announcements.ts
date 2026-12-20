// Team news on the server: who an item is for, what a person sees, the "New" marker, and the
// pinned items the Wednesday email carries. Announcements are `documents` rows (kind
// `announcement`), so drafts, revisions, restore and archive come from documents.ts; this
// file only reads them. Nothing here sends anything.
import {
	ANNOUNCEMENT_KIND,
	audienceChoices,
	coverId,
	fitsReader,
	hubTeamOf,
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
import type { Person, Service, Training } from '#lib/rota-types.js';
import { isEligible, parseCoordinators, parseEmails } from './access.js';
import { addDays, listPeople, listTraining, servicesInRange } from './db.js';
import { listGrants } from './role-grants.js';
import { listTeamMembers } from './team-members.js';
import { createDocument, listDocuments, type DocResult } from './documents.js';
import { jobsOf } from '#lib/team.js';
import { dataTeamsOf, teamRoleOf } from '#lib/teams.js';

const JOB_COLUMNS = [
	['camera', 'Camera'],
	['sound', 'Sound'],
	['pro', 'ProPresenter'],
	['stream', 'Stream'],
	['photo', 'Photo'],
	['video', 'Video']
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
	// Creative news: the Creative team (members and lead, the shoot board's readers), coordinators
	// and admins. A Creative member off the rota reads it too; their jobs are never looked up.
	const creative = can(roles, 'shoots.read');
	// News of a team added in the hub: the people who hold a role of it.
	const teams = new Set(dataTeamsOf(roles));
	// Someone off the rota (a worship guest) has no jobs, and their name must never borrow a
	// Roster person's jobs, so the rota is not read for them.
	if (!rota || seesAll || roles.includes('guest'))
		return { seesAll, jobs, services, worship, creative, teams };
	const [rows, people, training] = await Promise.all([
		servicesInRange(db, today, addDays(today, 120)),
		listPeople(db),
		listTraining(db)
	]);
	collectJobs(rota, rows, people, training, jobs, services);
	return { seesAll, jobs, services, worship, creative, teams };
}

/** Adds one person's jobs and services (from the rota rows, the Roster and Training) to the two sets. */
function collectJobs(
	rota: string,
	rows: Service[],
	people: Person[],
	training: Training[],
	jobs: Set<string>,
	services: Set<string>
) {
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
}

/**
 * How many people each audience reaches, for the composer ("Everyone (14)"). Counts only, never
 * names. Uses the same `fitsReader` rule as the team's News page, over the Roster's On rota
 * people with the jobs and services `readerFor` finds for them, plus anyone off the rota who
 * holds a live Worship or Creative team role. Coordinators and admins are in Worship and Creative
 * (they see their news) but never widen a job or service audience: they see everything anyway.
 * A team added in the hub is the people given a role of it, and nobody else.
 * The Creative team is anyone with a Photo or Video job or mark, or a live Creative team row.
 */
export async function audienceSizes(
	db: D1Database,
	today: string,
	coordinatorsText: string | null | undefined,
	adminEmailsText: string | null | undefined
): Promise<Record<Audience, number>> {
	const [rows, people, training, grants, allTeamRows] = await Promise.all([
		servicesInRange(db, today, addDays(today, 120)),
		listPeople(db),
		listTraining(db),
		listGrants(db),
		listTeamMembers(db)
	]);
	const teamRows = allTeamRows.filter((m) => m.team === 'worship');
	const coordinators = new Set(parseCoordinators(coordinatorsText));
	const admins = new Set(parseEmails(adminEmailsText));
	// The Worship team: stored team rows, plus old worship grants not yet archived (the fallback
	// that goes with the grant migration, docs/TEAMS-PLAN.md step 6).
	const live = [
		...teamRows.map((m) => ({ kind: m.kind, subject: m.subject })),
		...grants
			.filter((g) => !g.revokedAt && teamRoleOf(g.role)?.startsWith('worship:'))
			.map((g) => ({ kind: g.kind, subject: g.subject }))
	];
	const worshipRota = new Set(
		live.filter((g) => g.kind === 'rota').map((g) => g.subject.toLowerCase())
	);
	// The Creative team's stored rows and old Creative lead grants, the same way.
	const creativeLive = [
		...allTeamRows
			.filter((m) => m.team === 'creative')
			.map((m) => ({ kind: m.kind, subject: m.subject })),
		...grants
			.filter((g) => !g.revokedAt && teamRoleOf(g.role)?.startsWith('creative:'))
			.map((g) => ({ kind: g.kind, subject: g.subject }))
	];
	const creativeRota = new Set(
		creativeLive.filter((g) => g.kind === 'rota').map((g) => g.subject.toLowerCase())
	);
	const rosterEmails = new Set(people.map((p) => p.email.trim().toLowerCase()).filter(Boolean));
	const rosterNames = new Set(people.map((p) => p.rota.trim().toLowerCase()));
	// Each hub-added team's people, by Roster name or address.
	const audiences = audienceChoices();
	const added = new Map<string, Set<string>>();
	for (const a of audiences) {
		const team = hubTeamOf(a.value);
		if (team)
			added.set(
				team,
				new Set(
					allTeamRows
						.filter((m) => m.team === team)
						.map((m) => `${m.kind}:${m.subject.trim().toLowerCase()}`)
				)
			);
	}
	const out = Object.fromEntries(audiences.map((a) => [a.value, 0])) as Record<Audience, number>;
	for (const p of people.filter(isEligible)) {
		const jobs = new Set<string>();
		const services = new Set<string>();
		collectJobs(p.rota, rows, people, training, jobs, services);
		const key = p.rota.trim().toLowerCase();
		const lead = coordinators.has(key) || admins.has(p.email.trim().toLowerCase());
		const reader: Reader = {
			seesAll: false,
			jobs,
			services,
			worship: worshipRota.has(key) || lead,
			creative: creativeRota.has(key) || jobs.has('Photo') || jobs.has('Video') || lead,
			teams: new Set(
				[...added]
					.filter(
						([, who]) => who.has(`rota:${key}`) || who.has(`email:${p.email.trim().toLowerCase()}`)
					)
					.map(([team]) => team)
			)
		};
		for (const a of audiences) if (fitsReader(a.value, reader)) out[a.value]++;
	}
	// Worship people off the rota (a guest with a live grant by email, or by a name not on the Roster).
	const offRota = new Set(
		live
			.filter((g) =>
				g.kind === 'email' ? !rosterEmails.has(g.subject) : !rosterNames.has(g.subject)
			)
			.map((g) => g.subject)
	);
	out.all += offRota.size;
	out.worship += offRota.size;
	const creativeOff = new Set(
		creativeLive
			.filter((g) =>
				g.kind === 'email' ? !rosterEmails.has(g.subject) : !rosterNames.has(g.subject)
			)
			.map((g) => g.subject)
	);
	// Counted once in "everyone": someone off the rota on both teams is already there.
	out.all += [...creativeOff].filter((s) => !offRota.has(s)).length;
	out.creative += creativeOff.size;
	const counted = new Set([...offRota, ...creativeOff].map((s) => s.toLowerCase()));
	for (const [team, who] of added)
		for (const w of who) {
			const [kind, subject] = [w.slice(0, w.indexOf(':')), w.slice(w.indexOf(':') + 1)];
			if (kind === 'email' ? rosterEmails.has(subject) : rosterNames.has(subject)) continue;
			out[`team:${team}`]++;
			if (!counted.has(subject)) out.all++;
			counted.add(subject);
		}
	return out;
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

/**
 * When each post first went live: its earliest 'publish' revision. A later publish (a fixed typo, a
 * new cover) replaces the live copy and its `published_at`, but must not move the post's date, put
 * it back to the top or mark it New again. One query for all of them; a post with no publish
 * revision (never expected) falls back to its live copy's time.
 */
export async function firstPublished(db: D1Database, ids: string[]): Promise<Map<string, string>> {
	const out = new Map<string, string>();
	if (!ids.length) return out;
	const { results } = await db
		.prepare(
			`SELECT document_id AS id, MIN(edited_at) AS at FROM document_revisions
			 WHERE action = 'publish' AND document_id IN (${ids.map(() => '?').join(',')})
			 GROUP BY document_id`
		)
		.bind(...ids)
		.all<{ id: string; at: string }>();
	for (const r of results) out.set(r.id, r.at);
	return out;
}

/**
 * Every published item (live copy only), unfiltered. Dated by when it FIRST went live. When the
 * person last looked is read beside the posts, so the caller passes the read itself.
 */
async function published(db: D1Database, today: string, seen: Promise<string | null> | null) {
	const docsP = listDocuments(db, ANNOUNCEMENT_KIND).then((all) =>
		all.filter((d) => d.status === 'published' && d.published)
	);
	const [docs, first, seenAt] = await Promise.all([
		docsP,
		docsP.then((docs) =>
			firstPublished(
				db,
				docs.map((d) => d.id)
			)
		),
		seen
	]);
	const out: NewsItem[] = [];
	for (const d of docs) {
		if (!d.published) continue;
		const m = readAnnouncementMeta(d.published.meta);
		const at = first.get(d.id) ?? d.published.at;
		out.push({
			slug: d.slug,
			title: d.published.title,
			body: d.published.body,
			audience: m.audience,
			pinned: isPinned(m, today),
			pinUntil: m.pinUntil,
			cover: m.cover ?? '',
			coverNoPeople: !!m.coverNoPeople,
			minutes: m.minutes ?? '',
			publishedAt: at,
			by: d.published.by,
			unread: !!seenAt ? at > seenAt : true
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
	return (await published(db, today, rota ? lastSeen(db, rota) : null)).filter((n) =>
		fitsReader(n.audience, reader)
	);
}

/** How many posts meant for this person they have not opened yet: the Team news row in Chat. */
export async function unreadNews(
	db: D1Database,
	key: string,
	roles: readonly AnyRole[],
	today: string
): Promise<number> {
	const all = await newsFor(db, await readerFor(db, key, roles, today), key, today);
	return all.filter((n) => n.unread).length;
}

/** My Sundays' Team news card: the first three items, how many in all and how many are new. */
export async function newsCard(
	db: D1Database,
	rota: string,
	roles: readonly AnyRole[],
	today: string
): Promise<{
	items: Pick<NewsItem, 'slug' | 'title' | 'pinned' | 'unread' | 'publishedAt' | 'by'>[];
	total: number;
	unread: number;
}> {
	const all = await newsFor(db, await readerFor(db, rota, roles, today), rota, today);
	return {
		items: all.slice(0, 3).map(({ slug, title, pinned, unread, publishedAt, by }) => ({
			slug,
			title,
			pinned,
			unread,
			publishedAt,
			by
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

/** For the hub search: live items, title and body, linked at /my/news/<slug>. */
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
	/** `media:<id>` or empty. Checked by checkCover (news-cover.ts), which needs the library. */
	cover?: string;
	coverNoPeople?: boolean;
	/** Meeting date yyyy-MM-dd for minutes, or empty. */
	minutes?: string;
}

/** Words for the editor when the input cannot be saved, or null when it is fine. */
export function checkAnnouncement(
	v: AnnouncementInput,
	today: string
): { field: 'title' | 'audience' | 'pinUntil' | 'minutes'; message: string } | null {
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
	if (v.minutes && !/^\d{4}-\d{2}-\d{2}$/.test(v.minutes))
		return { field: 'minutes', message: 'Pick the meeting date, or leave it empty.' };
	return null;
}

export const announcementMeta = (v: AnnouncementInput) => ({
	audience: v.audience,
	pinUntil: v.pinUntil || null,
	...(coverId(v.cover)
		? { cover: v.cover, ...(v.coverNoPeople ? { coverNoPeople: true } : {}) }
		: {}),
	...(v.minutes ? { minutes: v.minutes } : {})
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
