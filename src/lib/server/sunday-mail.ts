// The rota emails (docs/EMAIL-PLAN.md): "your Sunday changed" (MAIL_ROTA), the cover ask and "it is
// covered" (MAIL_COVER). From the 5-minute pull only; every send goes through member-mail.ts.
// Nothing here names another person: not who took a job, not who was asked.
import { fillTokens, paragraphs } from '#lib/email-templates.js';
import type { Service } from '#lib/rota-types.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
import { specialOver } from '#lib/service-day.js';
import { isSlotKey } from '#lib/slots.js';
import { jobsOf, longDate } from '#lib/team.js';
import { signAskToken } from './ask-link.js';
import { DIGEST_PATH, sundayPath, SWAP_PATH } from './hub-paths.js';
import { addDays, getMeta, listChecklists, servicesInRange } from './db.js';
import { eyebrow, fineprint, layout, para, title, type MailBlock } from './email-kit.js';
import { calendarFile, cardCalendar } from './calendar-feed.js';
import { backAsItWas, stillTrue } from './schedule-notices.js';
import { coverAskBlocks, coveredBlocks, rotaChangeBlocks, swapBlocks } from './member-blocks.js';
import { askSuggestedAv } from './suggested-asks.js';
import { mailJobs } from './mail-words.js';
import { serviceOn } from '#lib/service-words.js';
import { toCard } from './team-sundays.js';
import {
	kindOn,
	sendToMember,
	startRun,
	type Links,
	type MemberMailEnv,
	type Run
} from './member-mail.js';
import type { Mail, MailDeps } from './mail.js';

export type SundayMailEnv = MemberMailEnv & { MAIL_ROTA?: string; MAIL_COVER?: string };

/** A change waits this long, so several edits to one Sunday make one email. */
export const SETTLE_MINUTES = 15;
/** Older changes are never sent: switching on must not replay a week. */
export const LOOK_BACK_HOURS = 24;

const ago = (now: Date, minutes: number) =>
	new Date(now.getTime() - minutes * 60_000).toISOString();

export function memberEmail(i: {
	subject: string;
	preheader: string;
	label: string;
	heading: string;
	blocks: MailBlock[];
	why: string;
	links: Links;
}): Omit<Mail, 'to'> {
	const words = i.links.words;
	const values = { subject: i.subject, firstName: i.links.firstName ?? '' };
	const subject = words ? fillTokens(words.subject, values).trim() || i.subject : i.subject;
	const extra = (field?: string) => paragraphs(field ?? '').map((p) => para(fillTokens(p, values)));
	const { html, text } = layout({
		subject,
		preheader: i.preheader,
		origin: i.links.origin,
		label: i.label,
		hero: i.links.hero,
		blocks: [
			eyebrow(i.label),
			title(i.heading),
			...extra(words?.intro),
			...i.blocks,
			...extra(words?.closing)
		],
		footNote: i.why,
		unsubscribe: i.links.unsubscribe,
		settings: i.links.settings,
		share: i.links.share
	});
	return {
		subject: subject.slice(0, 150),
		html,
		text,
		...(i.links.unsubscribe ? { unsubscribe: i.links.unsubscribe } : {}),
		...(i.links.oneClick ? { oneClick: i.links.oneClick } : {})
	};
}

/** One person's day as the email's card draws it. */
export async function dayCard(db: D1Database, row: Service, person: string, today: string) {
	const [meta, lists] = await Promise.all([getMeta(db), listChecklists(db)]);
	return toCard(row, person, meta?.setup ?? null, lists, today);
}

/** Every job they hold on the date now, over all of its rows (a Sunday, and a special beside it). */
const jobsLine = (rows: readonly Service[], person: string) => {
	const jobs = rows.flatMap((row) =>
		jobsOf(row, person).map((j) => `${SLOT_INFO[j.slot].job}, ${serviceOn(j.service, row)}`)
	);
	return jobs.length ? `You are on: ${jobs.join(' and ')}.` : 'You have no job that day now.';
};

async function rotaChanges(run: Run): Promise<number> {
	const { db, now } = run;
	const today = now.toISOString().slice(0, 10);
	const { results } = await db
		.prepare(
			`SELECT person, date, ref, title, detail, created_at FROM notifications
			 WHERE kind = 'sunday' AND person <> '*' AND date >= ? AND created_at >= ?
			 ORDER BY created_at`
		)
		.bind(today, ago(now, LOOK_BACK_HOURS * 60))
		.all<{
			person: string;
			date: string;
			ref: string;
			title: string;
			detail: string;
			created_at: string;
		}>();
	const groups = new Map<string, typeof results>();
	for (const r of results) {
		const k = `${r.person}|${r.date}`;
		groups.set(k, [...(groups.get(k) ?? []), r]);
	}
	let sent = 0;
	for (const rows of groups.values()) {
		const { person, date } = rows[0];
		// Taken off the rota: their jobs opening up is not news to send them (leaving.ts).
		const onRoster = run.people.find(
			(p) => p.rota.trim().toLowerCase() === person.trim().toLowerCase()
		);
		if (onRoster?.status === 'Not on rota') continue;
		// Still being edited: wait for the next run.
		if (rows[rows.length - 1].created_at > ago(now, SETTLE_MINUTES)) continue;
		const last = await db
			.prepare(
				`SELECT MAX(substr(ref, 12)) AS at FROM member_mail
				 WHERE kind LIKE 'rota%' AND person = ? AND substr(ref, 1, 10) = ?`
			)
			.bind(person.trim().toLowerCase(), date)
			.first<{ at: string | null }>();
		const fresh = rows.filter((r) => !last?.at || r.created_at > last.at);
		if (!fresh.length) continue;
		const services = await servicesInRange(db, date, date);
		// Put on and taken off again before this went: the email would argue with itself.
		const changes = stillTrue(fresh, services, person);
		if (!changes.length || backAsItWas(fresh, services, person)) continue;
		const now_ = jobsLine(services, person);
		const heading = `Your ${longDate(date)} changed`;
		const outcome = await sendToMember(run, {
			kind: 'rota',
			ref: `${date}:${fresh[fresh.length - 1].created_at}`,
			person,
			setting: 'rota',
			guardian: 'copy',
			digest: { title: heading, line: now_, path: sundayPath(date) },
			build: async (links) => {
				const cards = await Promise.all(services.map((s) => dayCard(db, s, person, today)));
				return {
					...memberEmail({
						subject: heading,
						preheader: now_,
						label: 'Schedule',
						heading,
						blocks: rotaChangeBlocks({
							origin: links.origin,
							date,
							jobs: cards.flatMap((c) => mailJobs(c, c.jobs)),
							changes: changes.map((r) => (r.detail ? `${r.title}. ${r.detail}` : r.title))
						}),
						why: 'You get this because your own place on the schedule changed.',
						links
					}),
					...calendarFile('sunday.ics', cardCalendar(cards))
				};
			}
		});
		if (outcome === 'sent') sent++;
	}
	return sent;
}

const slotJob = (slot: string) => (isSlotKey(slot) ? SLOT_INFO[slot].job : 'a job');
const slotService = (slot: string, row: Service) =>
	isSlotKey(slot) ? serviceOn(SLOT_INFO[slot].service, row) : '';

async function coverAsks(run: Run, secret: string): Promise<number> {
	const { db, now } = run;
	const { results } = await db
		.prepare(
			`SELECT r.id, r.asked, r.slot, r.service_id, s.date, s.special, s.note FROM slot_requests r JOIN services s ON s.id = r.service_id
			 WHERE r.status = 'open' AND r.expires_at > ?1 AND r.asked_at >= ?2 AND s.date >= ?3
			   -- A suggested person gets their own message (suggested-asks.ts), never this one too.
			   AND r.suggested_by IS NULL`
		)
		.bind(now.toISOString(), ago(now, LOOK_BACK_HOURS * 60), now.toISOString().slice(0, 10))
		.all<{
			id: string;
			asked: string;
			slot: string;
			service_id: string;
			date: string;
			special: number;
			note: string;
		}>();
	let sent = 0;
	for (const ask of results) {
		if (specialOver(now, { ...ask, special: !!ask.special })) continue;
		const job = slotJob(ask.slot);
		const heading = `Can you cover ${job} on ${longDate(ask.date)}?`;
		const outcome = await sendToMember(run, {
			kind: 'cover-ask',
			ref: ask.id,
			person: ask.asked,
			setting: null,
			guardian: 'instead',
			digest: { title: heading, line: 'Open it to answer.', path: DIGEST_PATH },
			build: async (links) => {
				const page = `${links.origin}/go/ask/${await signAskToken(secret, ask.id)}`;
				// The day as it would be with them on the job.
				const row = (await servicesInRange(db, ask.date, ask.date)).find(
					(s) => s.id === ask.service_id
				);
				const card = row
					? await dayCard(
							db,
							{ ...row, slots: { [ask.slot]: ask.asked } as Service['slots'] },
							ask.asked,
							ask.date
						)
					: null;
				const mail = memberEmail({
					subject: heading,
					preheader: 'Tap Yes or No. No sign-in needed.',
					label: 'Cover',
					heading,
					blocks: [
						...coverAskBlocks({
							origin: links.origin,
							date: ask.date,
							jobs: card ? mailJobs(card, card.jobs) : [],
							yes: `${page}?a=yes`,
							no: `${page}?a=no`
						}),
						fineprint('Nothing is saved until you press the button on the page that opens.')
					],
					why: 'You get this because a leader asked you to cover.',
					links
				});
				return {
					...mail,
					...calendarFile('sunday.ics', card ? cardCalendar(card, now, true) : null)
				};
			}
		});
		if (outcome === 'sent') sent++;
	}
	return sent;
}

/** Only for a "can't" the person pressed themselves: one a leader wrote down messages nobody but leaders. */
async function covered(run: Run): Promise<number> {
	const { db, now } = run;
	const { results } = await db
		.prepare(
			`SELECT id, service_id, slot, person FROM declines
			 WHERE returned_at IS NULL AND recorded_by IS NULL AND at >= ? ORDER BY at`
		)
		.bind(ago(now, 14 * 24 * 60))
		.all<{ id: string; service_id: string; slot: string; person: string }>();
	if (!results.length) return 0;
	const today = now.toISOString().slice(0, 10);
	const services = await servicesInRange(db, today, addDays(today, 90));
	let sent = 0;
	for (const d of results) {
		const row = services.find((s) => s.id === d.service_id);
		const holder = row?.slots[d.slot as SlotKey] ?? '';
		if (!row || !holder || holder.trim().toLowerCase() === d.person.trim().toLowerCase()) continue;
		// The leaders pressed "Not needed" on it: nobody took it, so never say that somebody did.
		const notNeeded = holder === NOT_NEEDED;
		const service = slotService(d.slot, row);
		const job = [slotJob(d.slot), service].filter(Boolean).join(', ');
		const heading = notNeeded
			? `${longDate(row.date)}: your job is not needed now`
			: `${longDate(row.date)}: your job is covered`;
		const line = notNeeded
			? `${job} is not needed that day. Nothing to do.`
			: `${job} is taken care of. Nothing to do.`;
		const outcome = await sendToMember(run, {
			kind: 'covered',
			ref: d.id,
			person: d.person,
			setting: 'rota',
			guardian: 'copy',
			digest: { title: heading, line, path: sundayPath(row.date) },
			build: (links) =>
				memberEmail({
					subject: heading,
					preheader: line,
					label: 'Cover',
					heading,
					blocks: coveredBlocks({
						origin: links.origin,
						date: row.date,
						job: slotJob(d.slot),
						service,
						notNeeded
					}),
					why: 'You get this because you said you could not make it.',
					links
				})
		});
		if (outcome === 'sent') sent++;
	}
	return sent;
}

/** A swap that asks something of you, or one of yours that moved. Names nobody: the hub page does. */
async function swapMail(run: Run): Promise<number> {
	const { db, now } = run;
	const since = ago(now, LOOK_BACK_HOURS * 60);
	const { results } = await db
		.prepare(
			`SELECT w.id, w.person, w.asked, w.taker, w.status, w.created_at, w.service_id, s.date
			 FROM swaps w JOIN services s ON s.id = w.service_id
			 WHERE s.date >= ?1 AND (w.created_at >= ?2 OR w.agreed_at >= ?2 OR w.decided_at >= ?2)`
		)
		.bind(now.toISOString().slice(0, 10), since)
		.all<{
			id: string;
			person: string;
			asked: string;
			taker: string;
			status: string;
			created_at: string;
			service_id: string;
			date: string;
		}>();
	let sent = 0;
	for (const w of results) {
		const day = longDate(w.date);
		const asking = w.status === 'open';
		const readers = asking ? [w.asked] : [w.person, w.taker];
		for (const person of readers.filter(Boolean)) {
			const heading = asking ? `A swap request for ${day}` : `Your swap for ${day} has moved on`;
			const line = asking
				? 'Someone asked to swap with you. Either answer is fine.'
				: 'Open it to see where it stands.';
			const outcome = await sendToMember(run, {
				kind: 'swap',
				ref: `${w.id}:${w.status}`,
				person,
				setting: 'rota',
				guardian: 'copy',
				digest: { title: heading, line, path: SWAP_PATH },
				build: async (links) => {
					const row = (await servicesInRange(db, w.date, w.date)).find(
						(s) => s.id === w.service_id
					);
					const card = row ? await dayCard(db, row, person, w.date) : null;
					return memberEmail({
						subject: heading,
						preheader: line,
						label: 'Swap',
						heading,
						blocks: swapBlocks({
							origin: links.origin,
							date: w.date,
							jobs: card ? mailJobs(card, card.jobs) : [],
							line
						}),
						why: 'You get this because a swap involves you.',
						links
					});
				}
			});
			if (outcome === 'sent') sent++;
		}
	}
	return sent;
}

/** The 5-minute pull. Returns how many went. Never throws; with both switches off, does nothing. */
export async function runSundayMail(
	db: D1Database,
	env: SundayMailEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	const rota = kindOn(env, env.MAIL_ROTA);
	const cover = kindOn(env, env.MAIL_COVER);
	if (!rota && !cover) return 0;
	try {
		const run = await startRun(db, env, now, deps);
		if (!run) return 0;
		let sent = 0;
		if (cover && env.LINK_SECRET) sent += await coverAsks(run, env.LINK_SECRET);
		if (cover) sent += (await askSuggestedAv(run, env)) + (await covered(run));
		if (rota) sent += (await rotaChanges(run)) + (await swapMail(run));
		return sent;
	} catch (e) {
		console.error('[sunday mail] did not run', (e as Error).name);
		return 0;
	}
}
