// The notification centre (the bell and /my/for-you): one list of what needs this person,
// built on request. Almost everything is derived from tables that already exist; only the
// pull's schedule diff is stored (`notifications`, schedule-notices.ts). Nothing here is
// emailed; push.ts reads the same sources and sends only the kinds that declare `push`. FOR_YOU_SOURCES is the single registry: each kind names the capability
// it needs (a kind the person lacks is never read); its group, priority, icon, colour and
// whether it can be muted are in KIND_META (#lib/notices.js). docs/REFERENCE.md "Notifications".
//
// Who is who: `rota` is the signed-in person's rota name and is used only by kinds behind a
// capability that rota people hold. `key` (personKey) keys everything stored about the
// viewer; someone off the rota is "guest:<id>", never their typed name.
//
// Read state: for_you_seen.seen_at is a forward-only cursor ("Mark all read");
// notification_reads marks single items. Unread = neither.
import { servicePath } from '#lib/service-page.js';
import { editorKey } from '#lib/service-order-edit.js';
import { orderNotices } from './order-alerts.js';
import { musicNotices } from './music-sends.js';
import { isDesk } from '#lib/team-pick.js';
import { KIND_TEAM, type NoticeTeam } from '#lib/notices.js';
import { slotTeam } from '#lib/rota-teams.js';
import { jobTeam } from '#lib/rota-teams.js';
import {
	ACTING_ROLE,
	can,
	type AnyRole,
	type Capability,
	type LeaderTeam
} from '#lib/capabilities.js';
import { deliveredFor, givenFor } from './media-requests.js';
import { askAnswersFor, askWords, openAsksFor } from './shoot-asks.js';
import { adminQueue, queueInputFrom } from '#lib/admin-queue.js';
import {
	badgeFor,
	defaultPrefs,
	GROUPS,
	shownWith,
	type NoticeGroup,
	type NoticeItem,
	type NoticePrefs,
	type NoticePriority,
	kindMeta
} from '#lib/notices.js';
import { jobWords } from '#lib/part-words.js';
import { jobWordsOn, placeOn } from '#lib/service-words.js';
import { allSlots, isSlotKey } from '#lib/slots.js';
import { shortDay } from '#lib/search/dates.js';
import { answerWords, plainNote, timeRange } from '#lib/meetings.js';
import { audienceWords } from '#lib/announcements.js';
import { badgeById, TIERS } from '#lib/badges.js';
import { levelDef } from '#lib/xp.js';
import { loadXp } from './xp.js';
import { KIND_WORDS, spotsLeft, spotsWords } from '#lib/shoots.js';
import { NOT_NEEDED, type Service as RotaService, type SlotKey } from '#lib/rota-types.js';
import type { Reader } from '#lib/announcements.js';
import {
	addDays,
	getService,
	listPeople,
	listTraining,
	servicesInRange,
	sundaysFor
} from './db.js';
import { NUDGE_DAYS, recentNudges, unansweredFor } from './service-nudges.js';
import { newsFor, readerFor } from './announcements.js';
import { recentPushSlugs } from './news-send.js';
import { coverData } from './admin-data.js';
import { creativeCants } from './creative-desk.js';
import { seatTeams, teamCants } from './team-part.js';
import { placeNotes, placeTitle } from './team-place-mail.js';
import { placeHolder } from './own-place.js';
import { confirmationsFor, isConfirmed } from './confirmations.js';
import { courseVisibleTo, liveCourses } from './courses.js';
import { ENQUIRY_JOB_WORDS, enquiryTeams, jobListWords, type EnquiryJob } from './enquiries.js';
import { worshipSignups } from './bring-in.js';
import { meetingsFor, personalReader, rsvpsFor } from './meetings.js';
import { listShoots } from './shoots.js';
import { shootReminderRows } from './shoot-reminders.js';
import { bandSeatNotices } from './band-mail.js';
import { leaderInbox } from './band-member.js';
import { bandOn } from './band-rota.js';
import { getHubSettings } from './hub-settings.js';
import { noticesFor as reviewNoticesFor } from './video-review.js';
import { listEvents, placesGivenTo, shortEvents, SHORT_DAYS } from './events.js';
import { youthAccountOn } from './hub-settings.js';
import { eventTimeWords, openWords, rolesOf, roleTeam } from '#lib/events.js';
import { parseTeamRole, type TeamId } from '#lib/teams.js';
import { SERVICE_GONE } from './service-acts.js';
import { jobName, offersFor, swapSentence, swapsForAdmin, swapsOf } from './swaps.js';
import { thanksFor } from './thanks.js';
import { passkeyOfferFor } from './passkey-offer.js';
import { openAssigned } from './learning-assign.js';
import { myRecaps } from './recap.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import { loadOrderAlerts } from './worship-watch.js';
import { youthQueueFor } from './social-youth.js';
import { alertKey } from '#lib/worship-watch.js';
import { reasonInfo } from '#lib/thanks.js';
import { signOffsWaiting, trainingRow } from './training-paths.js';
import { noticeDetailFor, stillTrue } from './schedule-notices.js';
import { teamsOfRoles } from '#lib/team-focus.js';
import { reportsForQueue, type ChatViewer } from './chat.js';
import { chatDraftsOf } from './chat-notify.js';

export type { NoticeItem as ForYouItem } from '#lib/notices.js';
export type { ForYouKind } from '#lib/notices.js';
import type { ForYouKind } from '#lib/notices.js';

/** The badge of a note about seats: Creative only when every one is, none for a hub-added team. */
const noticeTeam = (slots: readonly string[]): NoticeTeam | undefined => {
	const teams = slots.map(slotTeam);
	if (teams.every((t) => t === 'creative')) return 'creative';
	return teams.some(isDesk) ? 'av' : undefined;
};

/** Where each form lives for this person; null = there is no such form, so no notice. */
export interface FormLinks {
	checkIn: string | null;
	training: string | null;
}

/**
 * Where the notices point. The check-in kind hides while the in-app forms are off; the
 * training one opens the job paths.
 */
export const formLinks = (formsInApp: boolean): FormLinks => ({
	checkIn: formsInApp ? '/my/check-in' : null,
	training: '/my/learn/paths?tell=1'
});

/** What the rota kinds need of the overview (admin-data.ts); the overview itself also fits. */
type CoverNow = Pick<Awaited<ReturnType<typeof coverData>>, 'weeks' | 'confirmCard'>;

export interface ForYouViewer {
	rota: string;
	/** personKey(locals); defaults to the rota name. */
	key?: string;
	roles: readonly AnyRole[];
	today: string;
	/** ISO now. */
	now: string;
	forms?: FormLinks;
	/** The overview's data if the caller already reads it (rail.ts), else read here. */
	overview?: () => Promise<CoverNow>;
	/** The request (locals), so the game layer is derived once per request, not once a source. */
	owner?: object;
}

/** What a source returns: the item before read state. `read` = already settled or seen. */
export type Draft = Omit<NoticeItem, 'unread' | 'priority'> & {
	priority?: NoticePriority;
	read?: boolean;
};

interface Ctx {
	key: string;
	/** The viewer's own jobs, services and worship-team membership. */
	personal: () => Promise<Reader>;
	overview: () => Promise<CoverNow>;
	/** The swap offers to this person, read once for both swap kinds. */
	offers: () => ReturnType<typeof offersFor>;
}

export interface ForYouSource {
	kind: ForYouKind;
	cap: Capability;
	/** The team the capability is asked for, when the source is one team's (no team means AV). */
	team?: LeaderTeam;
	load: (db: D1Database, v: ForYouViewer, ctx: Ctx) => Promise<Draft[]>;
}

/** Offers decided, sign-offs and new courses older than this drop off. */
const RECENT_DAYS = 30;
/** How far ahead "Will you be there?" and meetings look. */
const CONFIRM_DAYS = 7;
const MEETING_DAYS = 60;
const MAX_ITEMS = 80;

const day = (id: string) => shortDay(id.slice(0, 10));
const daysAgo = (now: string, n: number) =>
	new Date(Date.parse(now) - n * 86_400_000).toISOString();

// ---------- the person's own Sundays ----------

const confirmNext: ForYouSource = {
	kind: 'confirm',
	cap: 'team.enter',
	async load(db, v) {
		const rows = await sundaysFor(db, v.rota, v.today, 8);
		const on = rows.filter((r) => r.jobs.length > 0 && !r.away);
		const date = on[0]?.service.date;
		if (!date || date > addDays(v.today, CONFIRM_DAYS)) return [];
		// Every service of that day they are on, each with its own answer (Nathan, 2026-12-20): a yes to
		// the first of two on Christmas Eve says nothing about the second.
		const sameDay = on.filter((r) => r.service.date === date);
		const said = await confirmationsFor(
			db,
			sameDay.map((r) => r.service.id)
		);
		return sameDay.map((row) => {
			const id = row.service.id;
			const mine = said.find((c) => c.serviceId === id && c.person === v.rota);
			const yes = isConfirmed(row.service, v.rota, mine);
			const jobs = row.jobs.map((k) => jobWordsOn(k, row.service)).join(' and ');
			return {
				kind: 'confirm' as const,
				key: `confirm:${id}`,
				at: yes ? (mine?.at ?? '') : '',
				title: yes ? `You said you'll be there, ${day(id)}` : `Will you be there ${day(id)}?`,
				detail: `${jobs}.`,
				href: '/my',
				team: noticeTeam(row.jobs),
				priority: yes ? ('fyi' as const) : ('answer' as const),
				read: yes,
				action: yes ? undefined : { type: 'confirm' as const, serviceId: id },
				lines: ["A tap on I'll be there tells the leaders. Nothing is emailed."]
			};
		});
	}
};

/**
 * "Can you be there?": a leader pressed "Remind" on the service page or in Many weeks
 * (service-nudges.ts). Each person reminded who still holds an unanswered place on that service gets
 * one note (and a phone notice, through the push kinds that exist): the AV and Creative words are the
 * "Will you be there?" note with its answer button, the band's the band seat note. Derived from the
 * stored press, so answering takes it away, and so does the leader's Undo; a reminder on another day
 * is a new note. Fixed words, never who asked or who else was asked.
 */
const nudged: ForYouSource = {
	kind: 'confirm',
	cap: 'service.read',
	async load(db, v) {
		const key = v.key ?? v.rota;
		const names = [key, v.rota].filter((n): n is string => !!n);
		const rows = await recentNudges(db, v.today, daysAgo(v.now, NUDGE_DAYS), names);
		if (!rows.length) return [];
		const band = bandOn(await getHubSettings(db));
		const out: Draft[] = [];
		// Each reminder's date and who has not answered it, all asked at once; null is nothing to say.
		const open = await Promise.all(
			rows.map(async (n) => {
				const me = n.team === 'band' ? key : v.rota;
				if (!me || (n.person && n.person !== me) || (n.team === 'band' && !band)) return null;
				const row = await getService(db, n.rowId);
				if (!row || !(await unansweredFor(db, row, { band }))[n.team].includes(me)) return null;
				return { n, me, row };
			})
		);
		for (const o of open) {
			if (!o) continue;
			const { n, me, row } = o;
			const id = `nudge:${n.rowId}:${n.team}${n.person ? `:${n.day}` : ''}`;
			if (n.team === 'band')
				out.push({
					kind: 'band-seat',
					key: id,
					at: n.at,
					when: day(n.rowId),
					title: `Can you be there on ${day(n.rowId)}?`,
					detail: 'Your band seat.',
					href: '/worship-team/band'
				});
			else {
				const jobs = allSlots(row.slots, row.date)
					.filter((k) => row.slots[k] === me)
					.map((k) => jobWordsOn(k, row))
					.join(' and ');
				out.push({
					kind: 'confirm',
					key: id,
					at: n.at,
					title: `Can you be there on ${day(n.rowId)}?`,
					detail: jobs ? `${jobs}.` : '',
					href: '/my',
					team: n.team,
					priority: 'answer',
					action: { type: 'confirm', serviceId: n.rowId },
					lines: ["A tap on I'll be there tells the leaders. Nothing is emailed."]
				});
			}
		}
		return out;
	}
};

/**
 * The order of a service this person is on changed after it was shown (order-alerts.ts): what
 * changed, once the changes have settled. A late one asks for "Seen it" and goes once pressed.
 */
const orderChanges: ForYouSource = {
	kind: 'order-change',
	cap: 'service.read',
	async load(db, v) {
		const key = v.key ?? v.rota;
		return (await orderNotices(db, key, v.today, new Date(v.now))).map((n) => ({
			kind: 'order-change' as const,
			key: n.key,
			at: n.at,
			title: n.title,
			detail: n.counts ? `${n.counts[0].toUpperCase()}${n.counts.slice(1)}.` : '',
			href: `${servicePath(n.date, 'order')}&service=${encodeURIComponent(editorKey(n.serviceId, n.service))}`,
			phone: `${day(n.date)}: ${n.counts}.`,
			lines: n.lines,
			...(n.seenId !== null && !v.roles.includes(ACTING_ROLE)
				? {
						priority: 'answer' as const,
						action: {
							type: 'order-seen' as const,
							date: n.date,
							alertId: n.seenId,
							change: n.change
						}
					}
				: {})
		}));
	}
};

/** The music a worship leader sent this person (music-sends.ts), until the day has passed. */
const musicSent: ForYouSource = {
	kind: 'music-sent',
	cap: 'service.read',
	async load(db, v) {
		return (await musicNotices(db, v.key ?? v.rota, v.today)).map((n) => ({
			kind: 'music-sent' as const,
			key: n.key,
			at: n.at,
			title: `Music for ${day(n.date)}`,
			detail: `${n.files} ${n.files === 1 ? 'file or link' : 'files and links'} to open.`,
			href: `${servicePath(n.date, 'order')}&service=${encodeURIComponent(editorKey(n.serviceId, n.service))}`,
			phone: `${day(n.date)}. Tap to open it.`,
			lines: n.songs
		}));
	}
};

/**
 * The person's own dates in a team added in the hub (team-place-mail.ts): they were put on one, and
 * "Will you be there?" in the week before. The kinds AV's dates use, so a phone gets the same words.
 * Derived from the rota, so an answer, a "can't" or being taken off takes it away. Someone on no
 * rota is found by the address they signed in with (own-place.ts), never by their shown name.
 */
const teamPlaces: ForYouSource = {
	kind: 'confirm',
	cap: 'notices.read',
	async load(db, v) {
		const rota = await placeHolder(db, v);
		if (!rota) return [];
		const recent = daysAgo(v.now, RECENT_DAYS);
		return (await placeNotes(db, rota, v.today, new Date(v.now), recent)).map((n) => ({
			kind: n.kind === 'ask' ? ('confirm' as const) : ('sunday' as const),
			key: `place:${n.id}:${n.slots}:${n.at || 'ask'}`,
			at: n.at,
			title: placeTitle(n),
			detail: `${n.jobs}.`,
			href: '/my',
			action: { type: 'confirm' as const, serviceId: n.id },
			lines: ["A tap on I'll be there tells the team's leaders. Nothing is emailed."]
		}));
	}
};

/** Rows the pull wrote for this person, or for the whole team (schedule-notices.ts). */
async function stored(db: D1Database, person: string, kind: string, today: string) {
	const { results } = await db
		.prepare(
			`SELECT id, date, ref, title, detail, created_at FROM notifications
			 WHERE person = ? AND kind = ? AND date >= ? ORDER BY created_at DESC, id LIMIT 40`
		)
		.bind(person, kind, today)
		.all<{
			id: string;
			date: string;
			ref: string;
			title: string;
			detail: string;
			created_at: string;
		}>();
	return results;
}

const sundayChanged: ForYouSource = {
	kind: 'sunday',
	cap: 'team.enter',
	async load(db, v) {
		// Only the latest word about each row.
		const seen = new Set<string>();
		const rows = await stored(db, v.rota, 'sunday', v.today);
		if (!rows.length) return [];
		const dates = rows.map((r) => r.date).sort();
		const services = await servicesInRange(db, dates[0], dates.at(-1)!);
		return stillTrue(rows.toReversed(), services, v.rota)
			.toReversed()
			.filter((r) => !seen.has(r.ref) && !!seen.add(r.ref))
			.map((r) => ({
				kind: 'sunday' as const,
				key: `sunday:${r.id}`,
				at: r.created_at,
				title: r.title,
				detail: r.detail,
				href: '/my'
			}));
	}
};

const newSundays: ForYouSource = {
	kind: 'service',
	cap: 'team.enter',
	async load(db, v) {
		// A Creative-only reader (Creative, not AV, not a leader) gets the Creative words.
		const teams = teamsOfRoles(v.roles);
		const team =
			teams.includes('creative') && !teams.includes('av') && !can(v.roles, 'rota.read')
				? 'creative'
				: 'av';
		return (await stored(db, '*', 'service', v.today)).map((r) => ({
			kind: 'service' as const,
			key: `service:${r.id}`,
			at: r.created_at,
			title: r.title,
			detail: noticeDetailFor(r.detail, team),
			href: '/my'
		}));
	}
};

// ---------- requests ----------

const asksForMe: ForYouSource = {
	kind: 'ask',
	cap: 'team.enter',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot, asked_by, asked_at, expires_at, suggested_by FROM slot_requests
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
				suggested_by: string | null;
			}>();
		const out: Draft[] = [];
		for (const r of results) {
			if (!isSlotKey(r.slot)) continue;
			const s = await getService(db, r.service_id);
			if (!s || s.date < v.today || s.slots[r.slot] !== '') continue;
			out.push({
				kind: 'ask',
				key: `ask:${r.id}`,
				at: r.asked_at,
				title: `Can you cover ${jobWordsOn(r.slot, s)} on ${day(r.service_id)}?`,
				// Their one message is the email: in the bell, but never a second one on the phone.
				detail: r.suggested_by ? `${r.suggested_by} suggested you.` : `${r.asked_by} asked you.`,
				...(r.suggested_by ? { priority: 'heads' as const } : {}),
				team: noticeTeam([r.slot]),
				href: '/my',
				action: { type: 'cover', requestId: r.id },
				lines: ['Yes puts you on the rota. No hands it back to the leaders.']
			});
		}
		return out;
	}
};

/**
 * "You're covered": a job this person said they can't do (`declines`) that somebody else now
 * holds. Their own former jobs only, and the words name the job and the day, never who took it.
 * Derived: nothing is stored, nothing is emailed or pushed. `at` is '' (the hub does not know
 * when the slot was filled), so it reads as new until opened or marked read.
 */
const covered: ForYouSource = {
	kind: 'covered',
	cap: 'team.enter',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot FROM declines
				 WHERE person = ? AND recorded_by IS NULL AND substr(service_id, 1, 10) >= ?
				 ORDER BY at DESC LIMIT 20`
			)
			.bind(v.rota, v.today)
			.all<{ id: string; service_id: string; slot: string }>();
		const rows = results.filter((r) => isSlotKey(r.slot));
		const services = new Map(
			await Promise.all(
				[...new Set(rows.map((r) => r.service_id))].map(
					async (id) => [id, await getService(db, id)] as const
				)
			)
		);
		// One line a job: the latest decline of it.
		const seen = new Set<string>();
		const out: Draft[] = [];
		for (const r of rows) {
			const slot = r.slot as SlotKey;
			const k = `${r.service_id}:${slot}`;
			if (seen.has(k)) continue;
			seen.add(k);
			const s = services.get(r.service_id);
			const holder = String(s?.slots[slot] ?? '').trim();
			if (!s || s.date < v.today || !holder || holder === NOT_NEEDED || holder === v.rota) continue;
			out.push({
				kind: 'covered',
				key: `covered:${r.id}`,
				at: '',
				title: `${jobWordsOn(slot, s)} on ${day(r.service_id)} is covered.`,
				detail: 'Thank you for telling us.',
				href: '/my',
				when: day(r.service_id)
			});
		}
		return out;
	}
};

/**
 * "The ask was covered another way": a leader asked this person to cover a job and somebody
 * else now holds it (the ask closed as taken, or lapsed and the job was filled since). Only
 * asks made to the reader, about one job; never who took it. Derived, in the hub only.
 */
const askClosed: ForYouSource = {
	kind: 'ask-closed',
	cap: 'team.enter',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot, asked_by, asked_at, answered_at, expires_at, status, suggested_by
				 FROM slot_requests
				 WHERE asked = ? AND status IN ('taken', 'expired', 'withdrawn') AND asked_at > ?
				   AND substr(service_id, 1, 10) >= ?
				 ORDER BY asked_at DESC LIMIT 20`
			)
			.bind(v.rota, daysAgo(v.now, RECENT_DAYS), v.today)
			.all<{
				id: string;
				service_id: string;
				slot: string;
				asked_by: string;
				asked_at: string;
				answered_at: string | null;
				expires_at: string;
				status: string;
				suggested_by: string | null;
			}>();
		const rows = results.filter((r) => isSlotKey(r.slot));
		const services = new Map(
			await Promise.all(
				[...new Set(rows.map((r) => r.service_id))].map(
					async (id) => [id, await getService(db, id)] as const
				)
			)
		);
		const out: Draft[] = [];
		for (const r of rows) {
			const slot = r.slot as SlotKey;
			const s = services.get(r.service_id);
			const holder = String(s?.slots[slot] ?? '').trim();
			if (!s || s.date < v.today || !holder || holder === NOT_NEEDED || holder === v.rota) continue;
			const closed = r.answered_at ?? (r.expires_at < v.now ? r.expires_at : r.asked_at);
			out.push({
				kind: 'ask-closed',
				key: `ask-closed:${r.id}`,
				at: closed,
				title: r.suggested_by
					? 'The job you were asked about is covered'
					: `${possessive(r.asked_by)} ask was covered another way`,
				detail: `${jobWordsOn(slot, s)} on ${day(r.service_id)} is sorted. Nothing for you to do.`,
				href: '/my',
				when: day(r.service_id)
			});
		}
		return out;
	}
};
const possessive = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`);

/** Each distinct row once, together: a notice names a special service by its own name, not its seat's. */
async function rowsOf(
	db: D1Database,
	ids: Iterable<string>
): Promise<Map<string, RotaService | null>> {
	return new Map(
		await Promise.all([...new Set(ids)].map(async (id) => [id, await getService(db, id)] as const))
	);
}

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
		const live = results.filter((r) => isSlotKey(r.slot) && r.service_id.slice(0, 10) >= v.today);
		const rows = await rowsOf(
			db,
			live.map((r) => r.service_id)
		);
		return live.map((r) => {
			const words = jobWords(r.slot as SlotKey, placeOn(rows.get(r.service_id)));
			return {
				kind: 'offer' as const,
				key: `offer:${r.id}`,
				at: r.decided_at,
				title:
					r.status === 'accepted'
						? `You're on ${words}, ${day(r.service_id)}`
						: `${words} on ${day(r.service_id)} was filled another way`,
				detail:
					r.status === 'accepted'
						? 'A leader took your offer. Thank you.'
						: 'Thanks for offering. Nothing more to do.',
				href: '/my'
			};
		});
	}
};

/**
 * New open shoots on the Creative board (src/lib/server/shoots.ts). The Training tab does not
 * track Photo and Video, so we cannot tell who is trained or learning: every team member sees
 * a new open shoot that still has a spot, unless they already hold one. Items are the shoot's
 * title, day and spots only.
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
					!s.claims.some((c) => c.person === (v.key ?? v.rota))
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
 * The lead-up to a shoot you hold a spot on (shoot-reminders.ts): the pull makes each step once;
 * this lists the person's own, from the last few days. Their own switch turns the list empty, so a
 * push carries none either. Words are the shoot's title, time and place only.
 */
const myShootReminders: ForYouSource = {
	kind: 'shoot-reminder',
	cap: 'shoots.read',
	async load(db, v) {
		// Keyed like the shoot spot itself (personKey), so someone off the Roster gets theirs.
		const rows = await shootReminderRows(db, v.key ?? v.rota, v.today);
		return rows.map((r) => ({
			kind: 'shoot-reminder' as const,
			key: `shoot-reminder:${r.id}`,
			at: r.at,
			title: r.title,
			detail: r.detail,
			href: r.href
		}));
	}
};

/**
 * A band seat in the next week you have not answered (band-mail.ts): the Friday pull makes the notice
 * once; this lists the person's own while the seat is still unanswered. Dark while the band rota is
 * off. Pushed with fixed words (push-rules.ts), never a name.
 */
const myBandSeat: ForYouSource = {
	kind: 'band-seat',
	cap: 'band.read',
	async load(db, v) {
		if (!bandOn(await getHubSettings(db))) return [];
		// A band member off the Roster is keyed guest:<id> (personKey), which `v.key` carries.
		const rows = await bandSeatNotices(db, v.key || v.rota, v.today, new Date(v.now));
		return rows.map((r) => ({
			kind: 'band-seat' as const,
			key: r.key,
			at: r.at,
			when: day(r.date),
			title: `Will you be there on ${day(r.date)}?`,
			detail: r.callTime ? `${r.position}, call ${r.callTime}.` : `${r.position}.`,
			href: '/worship-team/band'
		}));
	}
};

/**
 * Video review (docs/REFERENCE.md "Video review"): comments on, or a leader's answer to, a version YOU added.
 * Counts and the review's title only: never who commented or what they said. Hub only (`push`
 * stays off in KIND_META), keyed so a new comment is a new unread item.
 */
const myReviews: ForYouSource = {
	kind: 'review',
	cap: 'reviews.read',
	async load(db, v) {
		const list = await reviewNoticesFor(db, v.key ?? v.rota, daysAgo(v.now, RECENT_DAYS));
		return list.map((n) => ({
			kind: 'review' as const,
			key: n.key,
			at: n.at,
			title:
				n.kind === 'comments'
					? `${n.count === 1 ? 'A comment' : `${n.count} comments`} on ${n.title}`
					: n.decision === 'approved'
						? `${n.title} is approved`
						: `${n.title} needs changes`,
			detail: `Version ${n.version}`,
			href: `/my/social/reviews/${n.reviewId}`
		}));
	}
};

// ---------- the events rota ----------

/**
 * Events (docs/REFERENCE.md "Events rota"): a place a lead or coordinator gave you, keyed by personKey so a
 * worship band member off the rota hears too; and, for people on the rota, a new open event on a
 * team they are on that still has a place, unless they hold one or made the event. Words are the
 * event's title, day, time and room only: never who else is on it.
 */
const newEvents: ForYouSource = {
	kind: 'event',
	cap: 'notices.read',
	async load(db, v) {
		const given = (await placesGivenTo(db, v.key ?? v.rota, v.today)).map((g) => ({
			kind: 'event' as const,
			key: `event-on:${g.placeId}`,
			at: g.at,
			title: `You're on: ${g.event.title}`,
			detail: `${day(g.event.date)}, ${eventTimeWords(g.event)}. ${g.role}.`,
			href: can(v.roles, 'events.read') ? `/my/events?open=${g.event.id}` : '/worship-team'
		}));
		if (!can(v.roles, 'events.read') || !can(v.roles, 'team.enter') || !v.rota) return given;
		// The teams the person is ON (team roles), not every team a coordinator may read.
		const youthOn = await youthAccountOn(db);
		const teams = [
			...new Set(v.roles.map((r) => parseTeamRole(r)?.team).filter(Boolean) as TeamId[])
		].filter((t) => youthOn || t !== 'youth');
		if (!teams.length) return given;
		const since = daysAgo(v.now, RECENT_DAYS);
		const fresh = (await listEvents(db, { teams, from: v.today }))
			.filter(
				(e) =>
					e.createdAt >= since &&
					e.createdBy !== v.rota &&
					rolesOf(e, v.rota).length === 0 &&
					// An open place on one of their own teams' roles (a shared event has several).
					e.roles.some(
						(r) => r.places.length < r.needs && teams.includes(roleTeam(e.team, r.jobKey))
					)
			)
			.map((e) => ({
				kind: 'event' as const,
				key: `event:${e.id}`,
				at: e.createdAt,
				priority: 'fyi' as const,
				title: `New event: ${e.title}`,
				detail: `${day(e.date)}, ${eventTimeWords(e)}${e.place ? `, ${e.place}` : ''}. ${openWords(e)}.`,
				href: `/my/events?open=${e.id}`
			}));
		return [...given, ...fresh];
	}
};

/** A manager's events in the next two weeks still short of crew (their own teams only). */
const eventCrew: ForYouSource = {
	kind: 'event-crew',
	cap: 'events.manage',
	async load(db, v) {
		const short = await shortEvents(
			db,
			v.roles,
			await youthAccountOn(db),
			v.today,
			addDays(v.today, SHORT_DAYS)
		);
		return short.map((e) => ({
			kind: 'event-crew' as const,
			// Keyed by the count, so a place filled and lost again is news again.
			key: `event-crew:${e.id}:${e.open}`,
			at: '',
			title: `${e.title} needs ${e.open} more`,
			detail: `${day(e.date)}. Put someone in, or ask the team.`,
			href: `/my/events?tab=manage&crew=${e.id}`
		}));
	}
};

// ---------- thanks and the recap ----------

/** A coordinator's thanks to this person, only ever their own. */
const myThanks: ForYouSource = {
	kind: 'thanks',
	cap: 'thanks.receive',
	async load(db, v) {
		const since = daysAgo(v.now, RECENT_DAYS);
		return (await thanksFor(db, v.rota, 10))
			.filter((t) => t.createdAt >= since)
			.map((t) => ({
				kind: 'thanks' as const,
				key: `thanks:${t.id}`,
				at: t.createdAt,
				title: `Thank you: ${reasonInfo(t.reason).label}`,
				detail: t.note || `${t.from} sent you thanks.`,
				href: '/my/learn/progress#thanks'
			}));
	}
};

/**
 * The one quiet offer of a passkey, at the person's third sign-in (passkey-offer.ts). It reads
 * the request, so it is never built for a push, and never for a guardian looking at a child.
 */
const passkeyLine: ForYouSource = {
	kind: 'passkey',
	cap: 'notices.read',
	async load(db, v) {
		const who = v.owner as Partial<App.Locals> | undefined;
		if (!who?.user || who.actor) return [];
		const offer = await passkeyOfferFor(db, { userId: who.user.id, shared: !!who.shared });
		return offer
			? [
					{
						kind: 'passkey' as const,
						key: 'passkey',
						at: offer.at,
						title: 'Sign in faster on this device',
						detail: 'Add a passkey in Settings: your face, fingerprint or screen lock.',
						href: '/my/settings'
					}
				]
			: [];
	}
};

/** Something a leader gave this person to learn, until it is done. Their own only. */
const myAssigned: ForYouSource = {
	kind: 'assigned',
	cap: 'team.enter',
	async load(db, v) {
		return (await openAssigned(db, v.key ?? v.rota)).slice(0, 10).map((a) => ({
			kind: 'assigned' as const,
			key: `assigned:${a.id}`,
			at: a.createdAt,
			title: `Given to you: ${a.title}`,
			detail:
				[a.note, a.dueWords].filter(Boolean).join(' · ') || 'A leader gave you this to learn.',
			href: '/my/learn#assigned'
		}));
	}
};

/** "Your Sunday": your own part of a recap from the last two weeks. */
const myRecapNotice: ForYouSource = {
	kind: 'recap',
	cap: 'recap.own',
	async load(db, v) {
		if (sundayShelved('recap')) return [];
		const since = addDays(v.today, -14);
		return (await myRecaps(db, v.rota, 2))
			.filter((r) => r.row.date >= since)
			.map(({ row, part }) => ({
				kind: 'recap' as const,
				key: `recap:${row.date}`,
				at: row.generatedAt,
				title: `Your Sunday, ${day(row.date)}`,
				detail: part.thanks.length
					? 'What went well, and thanks for you.'
					: 'What went well on your part.',
				href: `/my/recap/${row.date}`
			}));
	}
};

// ---------- forms ----------

/** The viewer's Roster row while they are On rota, else null. */
async function rosterRow(db: D1Database, rota: string) {
	const me = (await listPeople(db)).find((p) => p.rota === rota);
	return me && me.status === 'On rota' ? me : null;
}

/**
 * The check-in writes the Roster's services, how often and best way to reach, so any of them
 * blank means there is no answer on file. The Sheet does not say when a round is open.
 */
const checkInDue: ForYouSource = {
	kind: 'checkin',
	cap: 'team.enter',
	async load(db, v) {
		const href = v.forms?.checkIn;
		if (!href) return [];
		const me = await rosterRow(db, v.rota);
		if (!me || (me.services && me.maxPerMonth && me.best)) return [];
		return [
			{
				kind: 'checkin',
				key: 'checkin:roster',
				at: '',
				title: 'Your check-in is due',
				detail: 'Which services, how often, and how to reach you.',
				href,
				lines: ['It goes away once your answers are on the Roster.']
			}
		];
	}
};

/** No Training row, or one with every job (Photo and Video too) blank: nobody knows what they can do yet. */
const trainingAsked: ForYouSource = {
	kind: 'training',
	cap: 'team.enter',
	async load(db, v) {
		const href = v.forms?.training;
		if (!href) return [];
		const me = await rosterRow(db, v.rota);
		if (!me) return [];
		const rows = await listTraining(db);
		if (!rows.length) return [];
		const row = trainingRow(rows, me);
		// Any job counts, Photo and Video included, so a Creative-only person is not asked.
		if (
			row &&
			[row.camera, row.sound, row.pro, row.stream, row.photo, row.video].some((x) => x?.trim())
		)
			return [];
		return [
			{
				kind: 'training',
				key: 'training:blank',
				at: '',
				title: 'Tell us what you can do',
				detail: 'You have not said which jobs you can do yet.',
				href,
				lines: ['It goes away once the Training tab shows your answers.']
			}
		];
	}
};

// ---------- updates ----------

/**
 * Team news for one person. A post a leader sent to the team with the phone tick (news-send.ts) is
 * `news-push` for three days after the send, so it may go to a phone (push-rules.ts: "Team news" and
 * its title); every other post, and those after three days, is plain `news` and never pushed.
 * Each post appears once, as one kind or the other.
 */
function newsSource(kind: 'news' | 'news-push'): ForYouSource {
	return {
		kind,
		cap: 'notices.read',
		async load(db, v, ctx) {
			const pushedP = recentPushSlugs(db, new Date(v.now));
			// Nothing sent lately: the push source has nothing to read.
			if (kind === 'news-push' && !(await pushedP).size) return [];
			const postsP = readerFor(db, v.rota, v.roles, v.today).then((reader) =>
				newsFor(db, reader, ctx.key, v.today)
			);
			const [pushed, posts] = await Promise.all([pushedP, postsP]);
			// Team news has a page for the team and for the worship team; a Creative or youth guest
			// reads it in the inbox itself (no page of theirs to send them to).
			const href = can(v.roles, 'team.enter')
				? '/my/news'
				: can(v.roles, 'worship.enter')
					? '/worship-team/news'
					: '/my/for-you';
			return posts
				.filter((n) => pushed.has(n.slug) === (kind === 'news-push'))
				.map((n) => ({
					kind,
					key: `${kind}:${n.slug}`,
					at: n.publishedAt,
					title: n.title,
					detail: `Team news from ${n.by}`,
					href: href === '/my/news' ? `/my/news/${n.slug}` : `${href}#${n.slug}`,
					// Opening Team news marks it read there too.
					read: !n.unread,
					lines: [audienceWords(n.audience)]
				}));
		}
	};
}

const teamNews = newsSource('news');
const teamNewsSent = newsSource('news-push');

const meetings: ForYouSource = {
	kind: 'meeting',
	cap: 'notices.read',
	async load(db, v, ctx) {
		const until = addDays(v.today, MEETING_DAYS);
		const [list, answers] = await Promise.all([
			meetingsFor(db, await ctx.personal(), v.today),
			rsvpsFor(db, ctx.key)
		]);
		return list
			.filter((m) => m.date <= until)
			.map((m) => {
				const answer = answers.get(m.slug) ?? null;
				return {
					kind: 'meeting' as const,
					key: `meeting:${m.slug}`,
					at: m.publishedAt,
					when: day(m.date),
					title: m.title,
					detail: `${day(m.date)}, ${timeRange(m)}${m.place ? `, ${m.place}` : ''}`,
					href: `/my/for-you?item=${encodeURIComponent(`meeting:${m.slug}`)}`,
					priority: answer ? ('fyi' as const) : ('answer' as const),
					read: !!answer,
					action: { type: 'rsvp' as const, meeting: m.slug, answer },
					lines: [answerWords(answer), ...(m.note.trim() ? [plainNote(m.note)] : [])]
				};
			});
	}
};

const signedOff: ForYouSource = {
	kind: 'signedoff',
	cap: 'team.enter',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, job, done_at, done_by FROM training_progress
				 WHERE person = ? AND undone_at IS NULL AND done_by != ? AND done_at >= ?
				 ORDER BY done_at DESC LIMIT 10`
			)
			.bind(v.rota, v.rota, daysAgo(v.now, RECENT_DAYS))
			.all<{ id: string; job: string; done_at: string; done_by: string }>();
		const JOB: Record<string, string> = {
			camera: 'Camera',
			sound: 'Sound',
			pro: 'ProPresenter',
			stream: 'Stream'
		};
		return results.map((r) => ({
			kind: 'signedoff' as const,
			key: `signedoff:${r.id}`,
			at: r.done_at,
			title: `${JOB[r.job] ?? r.job}: a step was signed off`,
			detail: `${r.done_by} signed it off.`,
			href: '/my/learn'
		}));
	}
};

const newCourses: ForYouSource = {
	kind: 'course',
	cap: 'notices.read',
	async load(db, v) {
		// First published, so editing an old course does not make it new again.
		const { results } = await db
			.prepare(
				`SELECT d.slug AS slug, MIN(r.edited_at) AS first FROM documents d
				 JOIN document_revisions r ON r.document_id = d.id AND r.action = 'publish'
				 WHERE d.kind = 'course' AND d.status = 'published'
				 GROUP BY d.slug HAVING first >= ? ORDER BY first DESC LIMIT 6`
			)
			.bind(daysAgo(v.now, RECENT_DAYS))
			.all<{ slug: string; first: string }>();
		if (!results.length) return [];
		const live = new Map((await liveCourses(db)).map((c) => [c.slug, c]));
		return results
			.flatMap((r) => {
				const c = live.get(r.slug);
				return c && courseVisibleTo(v.roles, c) ? [{ r, c }] : [];
			})
			.slice(0, 3)
			.map(({ r, c }) => ({
				kind: 'course' as const,
				key: `course:${r.slug}`,
				at: r.first,
				title: `New course: ${c.title}`,
				detail: 'In the Academy when you have a few minutes.',
				href: `/my/learn/c/${r.slug}`
			}));
	}
};

// ---------- coordinators ----------

/**
 * The overview's own "Needs you" lines that have no item of their own: the same data and the
 * same rules (admin-queue.ts), so /admin and the bell cannot disagree.
 */
async function queue(db: D1Database, v: ForYouViewer, ctx: Ctx) {
	const [overview, signOffs] = await Promise.all([
		ctx.overview(),
		can(v.roles, 'rota.edit') ? signOffsWaiting(db) : []
	]);
	const input = queueInputFrom(
		{ ...overview, offers: [], signOffs },
		{ enquiries: 0, day: (iso) => iso, sync: 'ok' }
	);
	return { input, lines: adminQueue(input) };
}

/**
 * A worship leader's "needs you": a band seat someone said they can't make, still waiting for a
 * leader (a decline never empties the seat, so it stays until the leader settles it). The bell
 * names the person (first name, leaders only); the push carries only the day (push-rules.ts).
 * Dark while the band rota is off.
 */
const bandCover: ForYouSource = {
	kind: 'band-cover',
	cap: 'band.manage',
	async load(db, v) {
		if (!bandOn(await getHubSettings(db))) return [];
		const { declines } = await leaderInbox(db, v.today);
		return declines.map((d) => ({
			kind: 'band-cover' as const,
			key: `band-cover:${d.date}:${d.serviceKey}|${d.positionId}|${d.first.toLowerCase()}`,
			at: '',
			title: `${d.first} can't make ${shortDay(d.date)}`,
			detail: 'A band seat needs a leader to fill it.',
			// Lands on the band's seats for that day.
			href: `/my/schedule/${d.date}?tab=people`
		}));
	}
};

const cantMakeIt: ForYouSource = {
	kind: 'cant',
	// Creative leads hold no hub-wide rota.read: each desk is checked per team inside the load.
	cap: 'admin.enter',
	async load(db, v, ctx) {
		const seen = new Set<string>();
		// The desks need nothing from each other, so they are read together.
		const [av, creative, places] = await Promise.all([
			// AV desk: the queue is cut to AV jobs, so a Photo or Video "can't" never reaches it.
			can(v.roles, 'rota.read', 'av') ? queue(db, v, ctx).then((q) => q.input.cant) : [],
			// Creative desk: Photo and Video jobs only, for Creative leads (and admins).
			can(v.roles, 'rota.read', 'creative') ? creativeCants(db, v.today) : [],
			teamCants(db, seatTeams(v.roles), v.today)
		]);
		const rows: { day: string; person: string }[] = [...av, ...creative];
		// A team added in the hub: its own leaders, about its own places (team-part.ts).
		const added = places.map((c) => ({
			kind: 'cant' as const,
			key: `cant:${c.day}:#${c.slot}:${c.person}`,
			at: '',
			title: `${c.person} can't make ${shortDay(c.day)}`,
			detail: `Still open: ${c.job}.${c.note ? ` They said: ${c.note}` : ''}`,
			href: `/my/schedule/${c.day}?tab=people`
		}));
		const desks = rows
			.filter((c) => {
				const k = `${c.day}:${c.person}`;
				return c.day >= v.today && !seen.has(k) && !!seen.add(k);
			})
			.map((c) => ({
				kind: 'cant' as const,
				key: `cant:${c.day}:${c.person}`,
				at: '',
				title: `${c.person} can't make ${shortDay(c.day)}`,
				detail: 'Find cover from the overview.',
				href: '/admin#queue'
			}));
		return [...desks, ...added];
	}
};

const openJobs: ForYouSource = {
	kind: 'open-jobs',
	cap: 'rota.read',
	async load(db, v, ctx) {
		const { input, lines } = await queue(db, v, ctx);
		// The queue has a row per open job now; this stays one item for the soonest Sunday.
		const soonest = input.weeks[0];
		if (!soonest) return [];
		const rows = lines.filter((l) => l.key === 'open' && l.date === soonest.date);
		return [
			{
				kind: 'open-jobs' as const,
				key: `open-jobs:${soonest.date}:${soonest.open}`,
				at: '',
				title: `${soonest.open} open ${soonest.open === 1 ? 'job' : 'jobs'} on ${shortDay(soonest.date)}`,
				detail:
					soonest.open === 1 && rows[0]
						? rows[0].detail
						: 'Who could cover each one is in Needs you on the overview.',
				href: '/admin#queue'
			}
		];
	}
};

const signOffsDue: ForYouSource = {
	kind: 'signoff',
	cap: 'rota.edit',
	async load(db) {
		// AV jobs: Photo and Video sign-offs are on the Creative desk's Today (step 3 tags For you by team).
		return (await signOffsWaiting(db))
			.filter((s) => jobTeam(s.key) === 'av')
			.map((s) => ({
				kind: 'signoff' as const,
				key: `signoff:${s.person}:${s.job}`,
				at: '',
				title: `${s.person} is ready for a sign-off`,
				detail: `${s.job}. Their next step is yours.`,
				href: `/admin/people/${encodeURIComponent(s.person)}`
			}));
	}
};

async function waitingEnquiries(db: D1Database, failed: boolean) {
	// Never the name or contact details here: those stay inside /admin/enquiries.
	const { results } = await db
		.prepare(
			`SELECT id, created_at, job, jobs FROM enquiries
			 WHERE stage = 'new' AND ${failed ? `notify = 'failed'` : `(notify IS NULL OR notify != 'failed')`}
			 ORDER BY created_at DESC LIMIT 20`
		)
		.all<{ id: number; created_at: string; job: string; jobs: string | null }>();
	// A band sign-up is the worship leaders' board, not the coordinators' (enquiry-board.ts).
	return results
		.filter((r) => enquiryTeams({ job: r.job, jobs: r.jobs ? r.jobs.split(',') : [] }).length > 0)
		.map((r) => ({
			id: r.id,
			at: r.created_at,
			job: ENQUIRY_JOB_WORDS[r.job as EnquiryJob] ?? 'Not sure yet'
		}));
}

const newEnquiries: ForYouSource = {
	kind: 'enquiry',
	cap: 'enquiries.read',
	async load(db) {
		return (await waitingEnquiries(db, false)).map((r) => ({
			kind: 'enquiry' as const,
			key: `enquiry:${r.id}`,
			at: r.at,
			title: 'Someone wants to try a Sunday',
			detail: `Interested in: ${r.job}`,
			href: '/admin/enquiries'
		}));
	}
};

/**
 * Creative leaders hear of Creative sign-ups from this moment on (Nathan, 2026-12-19): whatever was
 * already waiting on the board when it began is not announced.
 */
export const CREATIVE_ENQUIRIES_FROM = '2026-12-19T23:15:00.000Z';

// The same alert for someone who leads Creative and not AV: Photo, Video and "Not sure yet" sign-ups
// only (decision 12), never an AV-only, band or choir one. Whoever gets the AV alert already hears of
// every one of these there, so they get nothing from here: one alert per sign-up.
const newCreativeEnquiries: ForYouSource = {
	kind: 'enquiry',
	cap: 'enquiries.read',
	team: 'creative',
	async load(db, v) {
		if (can(v.roles, 'enquiries.read')) return [];
		const { results } = await db
			.prepare(
				`SELECT id, created_at, job, jobs FROM enquiries
				 WHERE stage = 'new' AND created_at >= ? ORDER BY created_at DESC LIMIT 50`
			)
			.bind(CREATIVE_ENQUIRIES_FROM)
			.all<{ id: number; created_at: string; job: string; jobs: string | null }>();
		return results
			.map((r) => ({ ...r, picked: r.jobs ? r.jobs.split(',') : [r.job] }))
			.filter((r) => enquiryTeams({ job: r.job, jobs: r.picked }).includes('creative'))
			.map((r) => ({
				kind: 'enquiry' as const,
				key: `enquiry:${r.id}`,
				at: r.created_at,
				team: 'creative' as const,
				title: 'Someone wants to try a Sunday',
				detail: `Interested in: ${jobListWords(
					r.picked.filter((j) => j === 'photo' || j === 'video' || j === 'any')
				)}`,
				href: '/admin/enquiries?team=creative'
			}));
	}
};

// A new worship sign-up (band or choir), for the worship leaders: the board they answer it on.
// Counts and jobs only, never the name or contact (bring-in.ts worshipSignups).
const newSignups: ForYouSource = {
	kind: 'band-signup',
	cap: 'band.enquiries',
	async load(db) {
		return (await worshipSignups(db)).map((r) => ({
			kind: 'band-signup' as const,
			key: `band-signup:${r.id}`,
			at: r.at,
			title: 'Someone would like to join the worship team',
			detail: `Interested in: ${r.jobs}`,
			href: '/admin/enquiries?view=band'
		}));
	}
};

const emailFailed: ForYouSource = {
	kind: 'email-failed',
	cap: 'enquiries.read',
	async load(db) {
		return (await waitingEnquiries(db, true)).map((r) => ({
			kind: 'email-failed' as const,
			key: `email-failed:${r.id}`,
			at: r.at,
			title: 'A new enquiry, and its email did not send',
			detail: `Interested in: ${r.job}. Nobody has been emailed about it.`,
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
		const live = results.filter((r) => isSlotKey(r.slot));
		const rows = await rowsOf(
			db,
			live.map((r) => r.service_id)
		);
		return live.map((r) => ({
			kind: 'open-offer' as const,
			key: `open-offer:${r.id}`,
			at: r.created_at,
			title: `${r.person} offered to take ${jobWords(r.slot as SlotKey, placeOn(rows.get(r.service_id)))}`,
			detail: `${day(r.service_id)}. Put them in from the overview.`,
			href: '/admin#queue'
		}));
	}
};

const openAsks: ForYouSource = {
	kind: 'open-ask',
	cap: 'rota.read',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT id, service_id, slot, asked, asked_by, asked_at, suggested_by FROM slot_requests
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
				suggested_by: string | null;
			}>();
		const live = results.filter((r) => isSlotKey(r.slot));
		const rows = await rowsOf(
			db,
			live.map((r) => r.service_id)
		);
		return live.map((r) => ({
			kind: 'open-ask' as const,
			key: `open-ask:${r.id}`,
			at: r.asked_at,
			title: `${r.asked} has not answered yet`,
			detail: `${jobWords(r.slot as SlotKey, placeOn(rows.get(r.service_id)))}, ${day(r.service_id)}. ${r.suggested_by ? 'Suggested' : 'Asked'} by ${r.asked_by}.`,
			href: '/admin#queue'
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
		const out: Draft[] = [];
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

// ---------- swaps ----------

const swapAsked: ForYouSource = {
	kind: 'swap-ask',
	cap: 'swaps.use',
	async load(db, _v, ctx) {
		const list = (await ctx.offers()).filter((o) => o.swap.asked);
		const rows = await rowsOf(
			db,
			list.flatMap((o) => [o.swap.serviceId, o.swap.wantServiceId])
		);
		return list.map(({ swap: s }) => ({
			kind: 'swap-ask' as const,
			key: `swap-ask:${s.id}`,
			at: s.createdAt,
			title: `${s.person} asks to swap: your ${day(s.wantServiceId)} for ${day(s.serviceId)}`,
			detail: `You would take ${jobName(s.slot, placeOn(rows.get(s.serviceId)))} on ${day(s.serviceId)}; ${s.person} takes your ${jobName(s.wantSlot || s.slot, placeOn(rows.get(s.wantServiceId)))} on ${day(s.wantServiceId)}.`,
			href: '/my/swap',
			action: { type: 'swap' as const, swapId: s.id },
			lines: ['Nothing changes until a leader approves it.']
		}));
	}
};

const swapOpen: ForYouSource = {
	kind: 'swap-open',
	cap: 'swaps.use',
	async load(db, _v, ctx) {
		const list = (await ctx.offers()).filter((o) => !o.swap.asked);
		const rows = await rowsOf(
			db,
			list.map((o) => o.swap.serviceId)
		);
		return list.map(({ swap: s }) => ({
			kind: 'swap-open' as const,
			key: `swap-open:${s.id}`,
			at: s.createdAt,
			title: `${s.person} would like to swap ${jobName(s.slot, placeOn(rows.get(s.serviceId)))}, ${day(s.serviceId)}`,
			detail: 'Open to everyone trained. Pick one of your Sundays to give in return.',
			href: '/my/swap'
		}));
	}
};

/** What happened to a swap you are part of, said calmly to both people. */
const SWAP_NEWS: Record<string, string> = {
	agreed: 'Agreed. Waiting for a leader',
	approving: 'Agreed. Waiting for a leader',
	done: 'Swapped. The rota is updated',
	declined: 'Not this time',
	refused: 'A leader kept the rota as it was',
	withdrawn: 'Taken back',
	expired: 'The offer lapsed',
	stale: 'Not swapped: the rota had changed',
	half: 'Ask a leader: check this swap'
};

const swapNews: ForYouSource = {
	kind: 'swap-news',
	cap: 'swaps.use',
	async load(db, v) {
		const swaps = (await swapsOf(db, v.rota, daysAgo(v.now, 14)))
			.filter((s) => s.status !== 'open' && (s.person === v.rota || s.taker === v.rota))
			// Closed with its service: the leader tells them (service-acts.ts).
			.filter((s) => s.outcome !== SERVICE_GONE);
		const rows = await rowsOf(
			db,
			swaps.flatMap((s) => [s.serviceId, s.wantServiceId])
		);
		return swaps.map((s) => ({
			kind: 'swap-news' as const,
			key: `swap-news:${s.id}:${s.status}`,
			at: s.decidedAt ?? s.agreedAt ?? s.createdAt,
			title: `${SWAP_NEWS[s.status]}: ${day(s.serviceId)}`,
			detail: `${swapSentence(s, { have: placeOn(rows.get(s.serviceId)), want: placeOn(rows.get(s.wantServiceId)) })}.`,
			href: '/my/swap'
		}));
	}
};

const swapApprove: ForYouSource = {
	kind: 'swap-approve',
	cap: 'swaps.approve',
	async load(db, v) {
		const list = await swapsForAdmin(db, v.today, new Date(v.now));
		return list.map((s) => ({
			kind: 'swap-approve' as const,
			key: `swap-approve:${s.id}`,
			at: s.agreedAt ?? s.createdAt,
			title: s.title,
			detail: s.problem || 'Approve it to change the rota.',
			href: '/admin#swaps'
		}));
	}
};

/** A new fault that is stopping someone: the overview's "Needs you" line, as an item. */
const faultsStopping: ForYouSource = {
	kind: 'fault',
	cap: 'faults.manage',
	async load(db) {
		const { results } = await db
			.prepare(
				`SELECT f.id AS id, f.what AS what, f.created_at AS at, g.name AS gear FROM faults f
				 LEFT JOIN gear g ON g.id = f.gear_id
				 WHERE f.state = 'new' AND f.stopping = 1 AND f.archived_at IS NULL
				 ORDER BY f.created_at DESC LIMIT 10`
			)
			.all<{ id: string; what: string; at: string; gear: string | null }>();
		return results.map((r) => ({
			kind: 'fault' as const,
			key: `fault:${r.id}`,
			at: r.at,
			title: `${r.gear || 'A fault'} is stopping someone`,
			detail: r.what,
			href: '/my/gear/faults'
		}));
	}
};

/**
 * "The Camera 2 fault you reported is fixed": the reporter's own fault, Fixed in the last
 * RECENT_DAYS and not archived. Matched on the stored reporter (`faults.person`, the rota name the
 * report was made under) to the signed-in person, never a form field. Names nobody who fixed it.
 */
const myFaultFixed: ForYouSource = {
	kind: 'fault-fixed',
	cap: 'faults.report',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT f.id AS id, f.updated_at AS at, g.name AS gear FROM faults f
				 LEFT JOIN gear g ON g.id = f.gear_id
				 WHERE f.person = ? AND f.state = 'fixed' AND f.archived_at IS NULL
				   AND f.updated_at >= ?
				 ORDER BY f.updated_at DESC LIMIT 10`
			)
			.bind(v.rota, daysAgo(v.now, RECENT_DAYS))
			.all<{ id: string; at: string; gear: string | null }>();
		return results.map((r) => ({
			kind: 'fault-fixed' as const,
			key: `fault-fixed:${r.id}`,
			at: r.at,
			title: r.gear
				? `The ${r.gear} fault you reported is fixed`
				: 'The fault you reported is fixed',
			detail: 'Thanks for telling us.',
			href: '/my/gear'
		}));
	}
};

/**
 * "The Camera 2 was due back Tue 9 Dec": the borrower's own open loan, from the day after its due
 * day. Matched on the stored person (`gear_loans.person`, the rota name) to the signed-in person.
 * Neutral words, nobody named, never red, hub only (`push` stays off in KIND_META).
 */
const myKitDue: ForYouSource = {
	kind: 'kit-due',
	cap: 'shoots.read',
	async load(db, v) {
		const { results } = await db
			.prepare(
				`SELECT l.id AS id, l.due_on AS due, g.name AS gear FROM gear_loans l
				 JOIN gear g ON g.id = l.gear_id
				 WHERE l.person = ? AND l.returned_at IS NULL AND l.archived_at IS NULL AND l.due_on < ?
				 ORDER BY l.due_on LIMIT 10`
			)
			.bind(v.rota, v.today)
			.all<{ id: string; due: string; gear: string }>();
		return results.map((r) => ({
			kind: 'kit-due' as const,
			key: `kit-due:${r.id}`,
			at: `${r.due}T12:00:00.000Z`,
			title: `The ${r.gear} was due back ${shortDay(r.due)}`,
			detail: 'Bring it back when you can, or take it again if you still need it.',
			href: '/my/shoots'
		}));
	}
};

/**
 * A media request you sent was delivered: a heads-up in the hub only (never pushed, never
 * emailed). The person is the signed-in rota person, never a form field; names nobody else.
 */
const requestDelivered: ForYouSource = {
	kind: 'request-delivered',
	cap: 'requests.send',
	async load(db, v) {
		const rows = await deliveredFor(db, v.rota, daysAgo(v.now, RECENT_DAYS));
		return rows.map((r) => ({
			kind: 'request-delivered' as const,
			key: `request-delivered:${r.id}`,
			at: r.at,
			title: `Your request is done: ${r.title}`,
			detail: 'Open it to see where to find it.',
			href: '/my/requests'
		}));
	}
};

/**
 * A leader gave you a media request ("Given to me" on /my/requests). Hub only, never pushed.
 * Keyed by the request and the moment it was given, so being given it again is a new item.
 */
const requestGiven: ForYouSource = {
	kind: 'request-given',
	cap: 'requests.send',
	async load(db, v) {
		if (!can(v.roles, 'team.enter')) return [];
		const rows = await givenFor(db, v.rota, daysAgo(v.now, RECENT_DAYS));
		return rows.map((r) => ({
			kind: 'request-given' as const,
			key: `request-given:${r.id}:${r.at}`,
			at: r.at,
			title: `A leader gave you a request: ${r.title}`,
			detail: 'It is under "Given to me" on your Requests page.',
			href: '/my/requests#given'
		}));
	}
};

/**
 * A leader asked you to take a spot on a shoot (shoot-asks.ts): Yes takes the spot through the
 * shoot board's own claim, No goes back to the leader. Hub only, never pushed.
 */
const shootAsksForMe: ForYouSource = {
	kind: 'shoot-ask',
	cap: 'shoots.read',
	async load(db, v) {
		if (!can(v.roles, 'team.enter')) return [];
		const rows = await openAsksFor(db, v.rota, v.today, new Date(v.now));
		return rows.map((a) => ({
			kind: 'shoot-ask' as const,
			key: `shoot-ask:${a.id}`,
			at: a.askedAt,
			when: day(a.date),
			title: `Can you do ${a.job} at ${a.title} on ${day(a.date)}?`,
			detail: `${a.askedBy.split(/\s+/)[0]} asked you.`,
			href: '/my/shoots',
			action: { type: 'shoot-ask', askId: a.id },
			lines: ['Yes takes the spot. No hands it back to the leader.']
		}));
	}
};

/** The answer to a shoot ask you made, for the leader who asked. First name only. */
const shootAskNews: ForYouSource = {
	kind: 'shoot-ask-news',
	cap: 'shoots.manage',
	async load(db, v) {
		const rows = await askAnswersFor(db, v.rota, daysAgo(v.now, RECENT_DAYS), new Date(v.now));
		return rows.map((a) => ({
			kind: 'shoot-ask-news' as const,
			key: `shoot-ask-news:${a.id}`,
			at: a.answeredAt ?? a.askedAt,
			title: `${askWords(a)}: ${a.title}`,
			detail:
				a.status === 'yes'
					? 'They have the spot now.'
					: 'The spot is still open. Ask someone else from the shoot list.',
			href: '/my/shoots'
		}));
	}
};

/** Every kind, each with the capability it needs. */
/**
 * The coming day's order of worship has not come in, or did not read well: the overview's
 * "Needs you" line as items, one per thing to check (worship-watch.ts). Never pushed.
 */
const orderWatch: ForYouSource = {
	kind: 'worship-order',
	cap: 'worship.manage',
	async load(db, v) {
		return (await loadOrderAlerts(db, new Date(v.now))).map((a) => ({
			kind: 'worship-order' as const,
			key: alertKey(a),
			at: a.at,
			when: shortDay(a.day),
			title: a.title,
			detail: a.detail,
			href: `/my/schedule/${a.day}?tab=files`
		}));
	}
};

/**
 * Youth approvers: each youth post waiting for a check, and one line when a posted youth post
 * picks someone no longer on the OK-to-post list. First names only, never pushed or emailed,
 * nothing while the youth switch is off (youthQueueFor checks it and the capability).
 */
const youthChecks: ForYouSource = {
	kind: 'youth-check',
	cap: 'social.youth.approve',
	async load(db, v) {
		const q = await youthQueueFor(db, v.roles);
		return [
			...q.waiting.map((w) => ({
				kind: 'youth-check' as const,
				key: `youth-check:${w.id}:${w.askedAt}`,
				at: w.askedAt,
				title: `${w.from} asked for a check`,
				detail: `Youth post: ${w.title}`,
				href: `/my/social/${w.id}`
			})),
			...(q.endedPosted
				? [
						{
							kind: 'youth-check' as const,
							key: `youth-ended:${q.endedPosted}`,
							at: '',
							title:
								q.endedPosted === 1
									? 'A posted youth post shows someone no longer on the OK to post list'
									: `${q.endedPosted} posted youth posts show someone no longer on the OK to post list`,
							detail: 'Look at it, and take it down in the app if it should come down.',
							href: '/my/social?account=youth'
						}
					]
				: [])
		];
	}
};

/**
 * Team chat (docs/REFERENCE.md "Team chat", build B): what landed after the person's read marker,
 * through THEIR level and mute for each room and direct message (chat-notify.ts: every room came
 * from `listRooms`, so a room they can no longer open never makes an item). The title names the
 * place; the detail (first name and first words) stays in the hub, and push words (push-rules.ts)
 * use the place only. One pass serves all the chat kinds of a request.
 */
function chatSource(
	kind:
		'chat-mention' | 'chat-reply' | 'chat-dm' | 'chat-room' | 'chat-announcement' | 'chat-digest'
): ForYouSource {
	return {
		kind,
		cap: 'chat.read',
		async load(db, v) {
			const viewer: ChatViewer = { key: v.key ?? v.rota, rota: v.rota || null, roles: v.roles };
			return chatDraftsOf(kind, db, viewer, new Date(v.now), v);
		}
	};
}

/** A leader's view of reports waiting for a decision (the decision itself is on Needs you). */
const chatReports: ForYouSource = {
	kind: 'chat-report',
	cap: 'chat.moderate',
	async load(db, v) {
		const viewer: ChatViewer = { key: v.key ?? v.rota, rota: v.rota || null, roles: v.roles };
		const rows = await reportsForQueue(db, viewer, new Date(v.now)).catch(() => []);
		return rows.map((r) => ({
			kind: 'chat-report' as const,
			key: `chat-report:${r.id}`,
			at: r.at,
			title: `A message was reported ${r.place}`,
			detail: `${r.from} reported it${r.reason ? `: ${r.reason}` : '.'}`,
			href: '/admin/feedback?show=chat'
		}));
	}
};

export const FOR_YOU_SOURCES: ForYouSource[] = [
	asksForMe,
	confirmNext,
	nudged,
	orderChanges,
	musicSent,
	teamPlaces,
	myOffers,
	covered,
	askClosed,
	sundayChanged,
	newSundays,
	newShoots,
	myShootReminders,
	myBandSeat,
	myReviews,
	newEvents,
	eventCrew,
	xpMoments,
	checkInDue,
	trainingAsked,
	teamNews,
	teamNewsSent,
	meetings,
	signedOff,
	newCourses,
	myThanks,
	passkeyLine,
	myAssigned,
	myRecapNotice,
	cantMakeIt,
	bandCover,
	openJobs,
	signOffsDue,
	newEnquiries,
	newCreativeEnquiries,
	newSignups,
	emailFailed,
	openOffers,
	openAsks,
	swapAsked,
	swapOpen,
	swapNews,
	swapApprove,
	faultsStopping,
	myFaultFixed,
	requestDelivered,
	requestGiven,
	shootAsksForMe,
	shootAskNews,
	myKitDue,
	orderWatch,
	youthChecks,
	chatSource('chat-mention'),
	chatSource('chat-reply'),
	chatSource('chat-dm'),
	chatSource('chat-room'),
	chatSource('chat-announcement'),
	chatSource('chat-digest'),
	chatReports
];

// ---------- read state and settings ----------

export async function readSeen(db: D1Database, key: string): Promise<{ seenAt: string } | null> {
	const r = await db
		.prepare(`SELECT seen_at FROM for_you_seen WHERE rota = ?`)
		.bind(key)
		.first<{ seen_at: string }>();
	return r ? { seenAt: r.seen_at } : null;
}

async function readsFor(db: D1Database, key: string): Promise<Set<string>> {
	const { results } = await db
		.prepare(`SELECT item FROM notification_reads WHERE person = ?`)
		.bind(key)
		.all<{ item: string }>();
	return new Set(results.map((r) => r.item));
}

/** Mark single items read. Keys longer than a key can be are ignored. */
export async function markRead(
	db: D1Database,
	key: string,
	items: readonly string[],
	now = new Date().toISOString()
): Promise<void> {
	const wanted = [...new Set(items)].filter((i) => i && i.length <= 300).slice(0, MAX_ITEMS);
	if (!key || !wanted.length) return;
	await db.batch(
		wanted.map((i) =>
			db
				.prepare(
					`INSERT INTO notification_reads (person, item, at) VALUES (?, ?, ?)
					 ON CONFLICT (person, item) DO NOTHING`
				)
				.bind(key, i, now)
		)
	);
}

/** "Mark all read": every item now unread, and the cursor moves forward (never back). */
export async function markAllRead(db: D1Database, v: ForYouViewer): Promise<void> {
	const key = v.key ?? v.rota;
	const { items } = await forYou(db, v);
	await markRead(
		db,
		key,
		items.filter((i) => i.unread).map((i) => i.key),
		v.now
	);
	await db
		.prepare(
			`INSERT INTO for_you_seen (rota, seen_at) VALUES (?, ?)
			 ON CONFLICT (rota) DO UPDATE SET seen_at = excluded.seen_at
			 WHERE excluded.seen_at > for_you_seen.seen_at`
		)
		.bind(key, v.now)
		.run();
}

export async function noticePrefs(db: D1Database, key: string): Promise<NoticePrefs> {
	const prefs = defaultPrefs();
	if (!key) return prefs;
	const { results } = await db
		.prepare(`SELECT grp, hub, email, push FROM notification_prefs WHERE person = ?`)
		.bind(key)
		.all<{ grp: string; hub: number; email: number; push: number }>();
	for (const r of results)
		if (r.grp in prefs)
			prefs[r.grp as NoticeGroup] = { hub: !!r.hub, email: !!r.email, push: !!r.push };
	return prefs;
}

/** Save the settings. `email` is only a stored wish: nothing reads it to send anything. */
export async function saveNoticePrefs(
	db: D1Database,
	key: string,
	prefs: NoticePrefs,
	now = new Date().toISOString()
): Promise<void> {
	if (!key) return;
	await db.batch(
		GROUPS.map(({ id }) =>
			db
				.prepare(
					`INSERT INTO notification_prefs (person, grp, hub, email, push, updated_at)
					 VALUES (?, ?, ?, ?, ?, ?)
					 ON CONFLICT (person, grp) DO UPDATE SET hub = excluded.hub,
						email = excluded.email, push = excluded.push, updated_at = excluded.updated_at`
				)
				.bind(key, id, prefs[id].hub ? 1 : 0, prefs[id].email ? 1 : 0, prefs[id].push ? 1 : 0, now)
		)
	);
}

// ---------- building the list ----------

export interface ForYouList {
	items: NoticeItem[];
	/** Items not read yet. */
	unread: number;
	/** The bell's number: needs an answer, plus unread heads-ups. */
	badge: number;
}

const once = <T>(f: () => Promise<T>) => {
	let p: Promise<T> | undefined;
	return () => (p ??= f());
};

/** The list for one person, newest first. A broken source is left out, never the whole list. */
// The layout's rail and the page under it both ask for the same list in one request: the list is
// built once per request (keyed by `owner`, the request's locals), which halves /my/for-you.
const perRequest = new WeakMap<object, Promise<ForYouList>>();

export function forYou(
	db: D1Database,
	v: ForYouViewer,
	sources: ForYouSource[] = FOR_YOU_SOURCES,
	opts: { everything?: boolean } = {}
): Promise<ForYouList> {
	if (!v.owner || sources !== FOR_YOU_SOURCES || opts.everything)
		return buildForYou(db, v, sources, opts);
	let p = perRequest.get(v.owner);
	if (!p) {
		p = buildForYou(db, v, sources, opts);
		perRequest.set(v.owner, p);
		// A failure is not remembered: the next ask tries again.
		p.catch(() => perRequest.delete(v.owner!));
	}
	return p;
}

async function buildForYou(
	db: D1Database,
	v: ForYouViewer,
	sources: ForYouSource[],
	/** `everything`: ignore "Show in the hub" (push has its own switch, push.ts). */
	opts: { everything?: boolean }
): Promise<ForYouList> {
	const key = v.key ?? v.rota;
	if (!key || !can(v.roles, 'notices.read')) return { items: [], unread: 0, badge: 0 };
	// What the person has read and muted is used only once the list is in, so it is read beside the
	// sources, never in front of them (docs/PERFORMANCE.md "The last three, 2026-12-20").
	const stateP = Promise.all([readSeen(db, key), readsFor(db, key), noticePrefs(db, key)]);
	stateP.catch(() => {}); // awaited below; never an unhandled rejection before that
	const ctx: Ctx = {
		key,
		personal: once(() => personalReader(db, v.rota, v.roles, v.today)),
		overview: v.overview ?? once(() => coverData(db, v.today)),
		offers: once(() => offersFor(db, v.rota, v.today, new Date(v.now)))
	};
	const lists = await Promise.all(
		sources
			.filter((s) => can(v.roles, s.cap, s.team))
			.map((s) =>
				s.load(db, v, ctx).catch((e) => {
					console.error(`for-you source "${s.kind}" failed`, e);
					return [] as Draft[];
				})
			)
	);
	const [seen, reads, prefs] = await stateP;
	const cursor = seen?.seenAt ?? '';
	const all: NoticeItem[] = lists
		.flat()
		.map(({ read, priority, ...i }) => ({
			...i,
			...((i.team ?? KIND_TEAM[i.kind]) ? { team: i.team ?? KIND_TEAM[i.kind] } : {}),
			priority: priority ?? kindMeta(i.kind).priority,
			unread: !read && !reads.has(i.key) && (i.at === '' || i.at > cursor)
		}))
		.filter((i) => opts.everything || shownWith(prefs, i))
		.sort((a, b) => b.at.localeCompare(a.at) || a.key.localeCompare(b.key));
	// A long list is cut from the quiet end: nothing that needs an answer is ever dropped.
	let room = MAX_ITEMS - all.filter((i) => i.priority === 'answer').length;
	const items = all.filter((i) => i.priority === 'answer' || room-- > 0);
	return { items, unread: items.filter((i) => i.unread).length, badge: badgeFor(items) };
}
