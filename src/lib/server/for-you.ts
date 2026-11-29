// "For you" (/my/for-you, the sidebar and More count): one list of what needs this person,
// newest first, built on request from tables that already exist. Nothing is emailed or
// pushed. Each kind names the capability it needs, as search sources do; a kind the person
// lacks is never read. README "For you".
//
// Read cursor: for_you_seen.seen_at (migration 0027), forward only like news_seen. An item
// is unread when it happened after that. "Your Sundays changed" compares the person's own
// rows now with the copy stored when they last opened For you (their own part only, never
// anyone else's name), so it shows until they have looked once.
import { can, type AnyRole, type Capability } from '#lib/capabilities.js';
import { SLOT_KEYS, type SlotKey } from '#lib/rota-types.js';
import { shortDay } from '#lib/search/dates.js';
import { JOBS } from '#lib/team.js';
import { serviceWords } from '#lib/admin-info.js';
import { addDays, getService, sundaysFor } from './db.js';
import { newsFor, readerFor } from './announcements.js';
import { ENQUIRY_JOB_WORDS, type EnquiryJob } from './enquiries.js';
import { listShoots } from './shoots.js';
import { badgeById, TIERS } from '#lib/badges.js';
import { levelDef } from '#lib/xp.js';
import { loadXp } from './xp.js';
import { KIND_WORDS, spotsLeft, spotsWords } from '#lib/shoots.js';

export type ForYouKind =
	| 'ask'
	| 'offer'
	| 'news'
	| 'sunday'
	| 'enquiry'
	| 'open-offer'
	| 'open-ask'
	| 'shoot'
	| 'level'
	| 'badge';

export interface ForYouItem {
	kind: ForYouKind;
	/** Stable for one thing ("ask:<id>"). */
	key: string;
	/** ISO time it happened; the list is newest first. */
	at: string;
	title: string;
	detail: string;
	href: string;
	unread: boolean;
}

export interface ForYouViewer {
	rota: string;
	roles: readonly AnyRole[];
	today: string;
	/** ISO now. */
	now: string;
	/** The request (locals), so the game layer is derived once per request, not once a source. */
	owner?: object;
}

interface Seen {
	seenAt: string;
	sundays: Record<string, string>;
	until: string;
}

interface Ctx {
	seen: Seen | null;
	/** This person's rows now (id to their part), for the next WINDOW_DAYS. */
	mine: Record<string, string>;
}

interface ForYouSource {
	kind: ForYouKind;
	cap: Capability;
	load: (db: D1Database, v: ForYouViewer, ctx: Ctx) => Promise<Omit<ForYouItem, 'unread'>[]>;
}

/** How far ahead "Your Sundays changed" looks: the Schedule's eight weeks. */
export const WINDOW_DAYS = 56;
/** Offers decided, and changes, older than this drop off the list. */
const RECENT_DAYS = 30;
const MAX_ITEMS = 60;

const jobWords = (slot: SlotKey) => `${JOBS[slot].role}, ${serviceWords(JOBS[slot].service)}`;
const isSlot = (v: string): v is SlotKey => (SLOT_KEYS as readonly string[]).includes(v);
const day = (serviceId: string) => shortDay(serviceId.slice(0, 10));
const daysAgo = (now: string, n: number) =>
	new Date(Date.parse(now) - n * 86_400_000).toISOString();

// ---------- the person's own rows ----------

/** "tradSound+contPro", "standby", "learning", "away", or "" (not on that row). */
export function myPart(
	slots: SlotKey[],
	flags: { standby: boolean; learning: boolean; away: boolean }
): string {
	return [
		...slots,
		flags.standby ? 'standby' : '',
		flags.learning ? 'learning' : '',
		flags.away ? 'away' : ''
	]
		.filter(Boolean)
		.join('+');
}

export async function myRowsNow(
	db: D1Database,
	rota: string,
	today: string
): Promise<Record<string, string>> {
	const until = addDays(today, WINDOW_DAYS);
	const rows = await sundaysFor(db, rota, today, 60);
	const out: Record<string, string> = {};
	for (const r of rows) {
		if (r.service.date > until) continue;
		const part = myPart(r.jobs, r);
		if (part) out[r.service.id] = part;
	}
	return out;
}

/** Words for one part: "Sound, Traditional and Stream, Traditional", "standing by". */
export function partWords(part: string): string {
	const bits = part.split('+').filter(Boolean);
	const jobs = bits.filter(isSlot).map(jobWords);
	if (bits.includes('away')) return 'away';
	if (jobs.length) return jobs.join(' and ');
	if (bits.includes('standby')) return 'standing by';
	if (bits.includes('learning')) return 'learning alongside';
	return '';
}

export interface SundayChange {
	id: string;
	before: string;
	after: string;
}

/** Rows (today to the old `until`) where this person's part is not what they last saw. */
export function sundayChanges(
	before: Record<string, string>,
	until: string,
	now: Record<string, string>,
	today: string
): SundayChange[] {
	const ids = new Set([...Object.keys(before), ...Object.keys(now)]);
	const out: SundayChange[] = [];
	for (const id of ids) {
		const d = id.slice(0, 10);
		if (d < today || !until || d > until) continue;
		const a = before[id] ?? '';
		const b = now[id] ?? '';
		if (a !== b) out.push({ id, before: a, after: b });
	}
	return out.sort((x, y) => x.id.localeCompare(y.id));
}

// ---------- sources ----------

const asksForMe: ForYouSource = {
	kind: 'ask',
	cap: 'team.enter',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot, asked_by, asked_at, expires_at FROM slot_requests
				 WHERE asked = ? AND status = 'open' AND expires_at > ?`
			)
			.bind(v.rota, v.now)
			.all<{
				id: string;
				service_id: string;
				slot: string;
				asked_by: string;
				asked_at: string;
				expires_at: string;
			}>();
		const out: Omit<ForYouItem, 'unread'>[] = [];
		for (const r of results) {
			if (!isSlot(r.slot)) continue;
			const s = await getService(db, r.service_id);
			if (!s || s.date < v.today || s.slots[r.slot] !== '') continue;
			out.push({
				kind: 'ask',
				key: `ask:${r.id}`,
				at: r.asked_at,
				title: `Can you cover ${jobWords(r.slot)} on ${day(r.service_id)}?`,
				detail: `${r.asked_by} asked you. Answer on My Sundays.`,
				href: '/my'
			});
		}
		return out;
	}
};

const myOffers: ForYouSource = {
	kind: 'offer',
	cap: 'team.enter',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot, status, decided_at FROM slot_offers
				 WHERE person = ? AND status IN ('accepted', 'stale') AND decided_at >= ?`
			)
			.bind(v.rota, daysAgo(v.now, RECENT_DAYS))
			.all<{ id: string; service_id: string; slot: string; status: string; decided_at: string }>();
		return results
			.filter((r) => isSlot(r.slot) && r.service_id.slice(0, 10) >= v.today)
			.map((r) => ({
				kind: 'offer' as const,
				key: `offer:${r.id}`,
				at: r.decided_at,
				title:
					r.status === 'accepted'
						? `You're on ${jobWords(r.slot as SlotKey)}, ${day(r.service_id)}`
						: `${jobWords(r.slot as SlotKey)} on ${day(r.service_id)} was filled another way`,
				detail:
					r.status === 'accepted'
						? 'A coordinator took your offer. Thank you.'
						: 'Thanks for offering. Nothing more to do.',
				href: '/my'
			}));
	}
};

const unseenNews: ForYouSource = {
	kind: 'news',
	cap: 'team.enter',
	async load(db, v) {
		const reader = await readerFor(db, v.rota, v.roles, v.today);
		return (await newsFor(db, reader, v.rota, v.today))
			.filter((n) => n.unread)
			.map((n) => ({
				kind: 'news' as const,
				key: `news:${n.slug}`,
				at: n.publishedAt,
				title: n.title,
				detail: `Team news from ${n.by}`,
				href: `/my/news#${n.slug}`
			}));
	}
};

const sundaysChanged: ForYouSource = {
	kind: 'sunday',
	cap: 'team.enter',
	async load(_db, v, ctx) {
		if (!ctx.seen) return [];
		return sundayChanges(ctx.seen.sundays, ctx.seen.until, ctx.mine, v.today).map((c) => {
			const now = partWords(c.after);
			return {
				kind: 'sunday' as const,
				key: `sunday:${c.id}:${c.after}`,
				// It changed after they last looked; the sync does not say exactly when.
				at: v.now,
				title: !c.after
					? `${day(c.id)}: you're no longer on the rota`
					: !c.before
						? `${day(c.id)}: you're now ${now === 'away' ? 'marked away' : `on ${now}`}`
						: `${day(c.id)} changed: now ${now === 'away' ? 'marked away' : now}`,
				detail: c.before ? `Was ${partWords(c.before)}.` : 'New on your Sundays.',
				href: '/my'
			};
		});
	}
};

const newEnquiries: ForYouSource = {
	kind: 'enquiry',
	cap: 'enquiries.read',
	async load(db) {
		// Never the name or contact details here: those stay inside /admin/enquiries.
		const { results } = await db
			.prepare(
				`SELECT id, created_at, job FROM enquiries WHERE stage = 'new' ORDER BY created_at DESC LIMIT 20`
			)
			.all<{ id: number; created_at: string; job: string }>();
		return results.map((r) => ({
			kind: 'enquiry' as const,
			key: `enquiry:${r.id}`,
			at: r.created_at,
			title: 'Someone wants to try a Sunday',
			detail: `Interested in: ${ENQUIRY_JOB_WORDS[r.job as EnquiryJob] ?? 'Not sure yet'}`,
			href: '/admin/enquiries'
		}));
	}
};

const openOffers: ForYouSource = {
	kind: 'open-offer',
	cap: 'rota.read',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot, person, created_at FROM slot_offers
				 WHERE status = 'open' AND service_id >= ? ORDER BY created_at DESC LIMIT 30`
			)
			.bind(v.today)
			.all<{ id: string; service_id: string; slot: string; person: string; created_at: string }>();
		return results
			.filter((r) => isSlot(r.slot))
			.map((r) => ({
				kind: 'open-offer' as const,
				key: `open-offer:${r.id}`,
				at: r.created_at,
				title: `${r.person} offered to take ${jobWords(r.slot as SlotKey)}`,
				detail: `${day(r.service_id)}. Put them in from the overview.`,
				href: '/admin'
			}));
	}
};

const openAsks: ForYouSource = {
	kind: 'open-ask',
	cap: 'rota.read',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot, asked, asked_by, asked_at FROM slot_requests
				 WHERE status = 'open' AND expires_at > ? AND service_id >= ? ORDER BY asked_at DESC LIMIT 30`
			)
			.bind(v.now, v.today)
			.all<{
				id: string;
				service_id: string;
				slot: string;
				asked: string;
				asked_by: string;
				asked_at: string;
			}>();
		return results
			.filter((r) => isSlot(r.slot))
			.map((r) => ({
				kind: 'open-ask' as const,
				key: `open-ask:${r.id}`,
				at: r.asked_at,
				title: `${r.asked} has not answered yet`,
				detail: `${jobWords(r.slot as SlotKey)}, ${day(r.service_id)}. Asked by ${r.asked_by}.`,
				href: '/admin'
			}));
	}
};

/**
 * New open shoots on the Creative board (src/lib/server/shoots.ts). The Training tab does not
 * track Photo and Video, so we cannot tell who is trained or learning: every team member sees
 * a new open shoot that still has a spot, unless they already hold one. Items are the shoot's
 * title, day and spots only; the cursor makes an old shoot read as seen.
 */
const newShoots: ForYouSource = {
	kind: 'shoot',
	cap: 'shoots.read',
	async load(db, v) {
		const shoots = await listShoots(db);
		return shoots
			.filter(
				(s) =>
					s.status === 'open' &&
					s.date >= v.today &&
					spotsLeft(s) > 0 &&
					!s.claims.some((c) => c.person === v.rota)
			)
			.map((s) => ({
				kind: 'shoot' as const,
				key: `shoot:${s.id}`,
				at: s.createdAt,
				title: `New shoot: ${s.title}`,
				detail: `${day(s.date)}, ${KIND_WORDS[s.kind]}. ${spotsWords(s)}.`,
				href: '/my/shoots'
			}));
	}
};

/**
 * A level reached or a badge earned that the person has not been shown yet (the Academy moment
 * stores "seen" in xp_seen, so these drop off once it has been). Own numbers only, derived
 * from existing tables; nothing here is ever red or counts down.
 */
const xpMoments: ForYouSource = {
	kind: 'level',
	cap: 'team.enter',
	async load(db, v) {
		const p = await loadXp(v.owner ?? {}, db, {
			person: v.rota,
			rota: v.rota,
			roles: v.roles,
			today: v.today
		});
		const out: Omit<ForYouItem, 'unread'>[] = [];
		if (p.moment.level && p.moment.level > 1) {
			const d = levelDef(p.moment.level);
			out.push({
				kind: 'level',
				key: `level:${p.moment.level}`,
				at: v.now,
				title: `Level up: ${d.title}`,
				detail: `You reached level ${p.moment.level} with ${p.total} XP.`,
				href: '/my/learn/progress'
			});
		}
		for (const id of p.moment.badges) {
			const b = badgeById(id);
			if (!b) continue;
			out.push({
				kind: 'badge',
				key: `badge:${id}`,
				at: v.now,
				title: `New badge: ${b.name}`,
				detail: `${TIERS[b.tier].label}. ${b.how}`,
				href: '/my/learn/progress'
			});
		}
		return out;
	}
};

/** Every kind, each with the capability it needs. */
export const FOR_YOU_SOURCES: ForYouSource[] = [
	asksForMe,
	myOffers,
	unseenNews,
	sundaysChanged,
	newEnquiries,
	openOffers,
	openAsks,
	newShoots,
	xpMoments
];

// ---------- the cursor ----------

export async function readSeen(db: D1Database, rota: string): Promise<Seen | null> {
	const r = await db
		.prepare(`SELECT seen_at, sundays, until FROM for_you_seen WHERE rota = ?`)
		.bind(rota)
		.first<{ seen_at: string; sundays: string; until: string }>();
	if (!r) return null;
	let sundays: Record<string, string> = {};
	try {
		const v = JSON.parse(r.sundays);
		if (v && typeof v === 'object' && !Array.isArray(v)) sundays = v;
	} catch {
		// A spoiled copy: compare against nothing (no false "changed").
	}
	return { seenAt: r.seen_at, sundays, until: r.until };
}

/**
 * Store what the person has now seen. seen_at only moves forward; the Sundays copy is
 * always the latest. `seenAt` '' = a first visit stored as a baseline (everything before
 * it still counts as unread).
 */
export async function writeSeen(
	db: D1Database,
	rota: string,
	seenAt: string,
	mine: Record<string, string>,
	until: string
): Promise<void> {
	await db
		.prepare(
			`INSERT INTO for_you_seen (rota, seen_at, sundays, until) VALUES (?, ?, ?, ?)
			 ON CONFLICT (rota) DO UPDATE SET
				seen_at = CASE WHEN excluded.seen_at > for_you_seen.seen_at THEN excluded.seen_at ELSE for_you_seen.seen_at END,
				sundays = excluded.sundays,
				until = excluded.until`
		)
		.bind(rota, seenAt, JSON.stringify(mine), until)
		.run();
}

// ---------- building the list ----------

export interface ForYouList {
	items: ForYouItem[];
	unread: number;
}

/** The list for one person. A broken source is left out, never the whole list. */
export async function forYou(
	db: D1Database,
	v: ForYouViewer,
	sources: ForYouSource[] = FOR_YOU_SOURCES
): Promise<ForYouList & { mine: Record<string, string>; firstVisit: boolean }> {
	const [seen, mine] = await Promise.all([
		readSeen(db, v.rota),
		can(v.roles, 'team.enter') ? myRowsNow(db, v.rota, v.today) : Promise.resolve({})
	]);
	const ctx: Ctx = { seen, mine };
	const lists = await Promise.all(
		sources
			.filter((s) => can(v.roles, s.cap))
			.map((s) =>
				s.load(db, v, ctx).catch((e) => {
					console.error(`for-you source "${s.kind}" failed`, e);
					return [];
				})
			)
	);
	const cursor = seen?.seenAt ?? '';
	const items = lists
		.flat()
		.map((i) => ({ ...i, unread: i.kind === 'sunday' || i.at > cursor }))
		.sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key))
		.slice(0, MAX_ITEMS);
	return { items, unread: items.filter((i) => i.unread).length, mine, firstVisit: !seen };
}

/**
 * The count for the sidebar and More. A person never seen before gets a baseline row
 * (their Sundays now, cursor empty) so a later change can be told apart from a first look.
 */
export async function forYouCount(db: D1Database, v: ForYouViewer): Promise<number> {
	const r = await forYou(db, v);
	if (r.firstVisit && can(v.roles, 'team.enter'))
		await writeSeen(db, v.rota, '', r.mine, addDays(v.today, WINDOW_DAYS));
	return r.unread;
}

/** Opening For you: the list as it was (unread marked), then the cursor moves to now. */
export async function openForYou(db: D1Database, v: ForYouViewer): Promise<ForYouList> {
	const r = await forYou(db, v);
	await writeSeen(db, v.rota, v.now, r.mine, addDays(v.today, WINDOW_DAYS));
	return { items: r.items, unread: r.unread };
}
