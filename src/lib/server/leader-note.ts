// "Email my leader" (docs/REFERENCE.md "Email my leader"): a person's own short note about a date
// they are on, emailed to the leaders of that date's team when they press Send, and at no other
// time. Who they are and what they are on is worked out here, never taken from the form. An address
// is never returned, logged or kept, and neither are the words. Replies go to the person, or to a
// linked child's parent or guardian.
import { NOTE_MAX, type NoteAbout, type NoteForm } from '#lib/leader-note.js';
import type { AnyRole } from '#lib/capabilities.js';
import { can } from '#lib/capabilities.js';
import { serviceName } from '#lib/catalog.js';
import { churchTime } from '#lib/push-rules.js';
import { TEAM_LABELS } from '#lib/teams.js';
import { slotTeam } from '#lib/slots.js';
import { withAmPm } from '#lib/team.js';
import { addDays, audit, todayIso } from './db.js';
import { isOnChoir } from './choir.js';
import { jobLine } from './email-kit.js';
import { homeBandSeats } from './home-band.js';
import { sendMail, type MailDeps } from './mail.js';
import { recipientsFor, startRun, type MemberMailEnv, type Run } from './member-mail.js';
import { leaderNoteBlocks } from './member-blocks.js';
import { rosterName } from './own-place.js';
import { teamLeads, type ReplyTeam } from './reply-to.js';
import { takeSelfLimit } from './self-limits.js';
import { memberEmail } from './sunday-mail.js';
import { myTeamCards } from './team-part.js';
import { currentTeamDay, loadMySundays, loadThisSunday } from './team-sundays.js';
import { serviceTime } from '#lib/team.js';
import { getMeta } from './db.js';

/** Who is writing: the key their own rows use, their name, and what they may open. */
export interface Writer {
	key: string;
	name: string;
	roles: readonly AnyRole[];
}

const KEEP_DAYS = 30;
export const NOTE_WORDS = {
	off: 'The hub can’t send email right now. Please tell a leader another way.',
	noAddress:
		'The hub has no email address for you, so a leader could not reply. Ask a leader to add one.',
	notOn: 'You are not on that date any more. Close this and look again.',
	nobody: 'That team has no other leader the hub can email.',
	empty: 'Write a few words first.',
	long: `Keep it under ${NOTE_MAX} characters.`,
	cap: 'You have sent five notes today. Please ring or text a leader instead.',
	failed: 'That did not send. Please try again in a few minutes.',
	limited: 'The hub has sent all the email it can today. Please tell a leader another way.',
	already: 'That note has already been sent.'
} as const;

type Place = { date: string; team: ReplyTeam; what: string };

/** Every date ahead this person is on, by team: the AV, Creative, added team, band and choir places. */
async function placesOf(db: D1Database, w: Writer, now: Date): Promise<Place[]> {
	const today = todayIso(now);
	const rota = await rosterName(db, w.key);
	const [sundays, teams, band, choir, from, meta] = await Promise.all([
		rota ? loadMySundays(db, rota, today, now) : null,
		rota ? myTeamCards(db, rota, today, now) : [],
		homeBandSeats(db, w.key, w.roles, today),
		can(w.roles, 'worship.enter') ? isOnChoir(db, w.key) : false,
		currentTeamDay(db, today, now),
		getMeta(db)
	]);
	const out: Place[] = [];
	const cards = [...(sundays?.next ? [sundays.next] : []), ...(sundays?.upcoming ?? []), ...teams];
	for (const c of cards) {
		if (c.away) continue;
		const date = c.date.slice(0, 10);
		for (const j of c.jobs) {
			const what = c.special && c.note ? `${jobLine(j).split(',')[0]}, ${c.note}` : '';
			out.push({ date, team: slotTeam(j.slot), what: what || jobLine(j, false, date) });
		}
		if (!c.jobs.length && (c.standby || c.learning))
			out.push({ date, team: 'av', what: c.standby ? 'Standby' : 'Learning' });
	}
	for (const b of band) {
		if (b.declined) continue;
		const time = serviceTime(
			meta?.setup ?? null,
			b.name as Parameters<typeof serviceTime>[1],
			b.date,
			false
		);
		out.push({
			date: b.date.slice(0, 10),
			team: 'worship',
			what: [b.position, serviceName(b.name, b.date), time && withAmPm(time)]
				.filter(Boolean)
				.join(', ')
		});
	}
	if (choir) {
		const { date } = await loadThisSunday(db, rota, from);
		if (date) out.push({ date: date.slice(0, 10), team: 'worship', what: 'Choir' });
	}
	return out.filter((p) => p.date >= from && p.team);
}

type About = NoteAbout & { team: ReplyTeam; to: { address: string; name: string }[] };

const roleWords = (team: ReplyTeam) =>
	`${(TEAM_LABELS as Record<string, string>)[team] ?? team} leader`;

async function aboutsOf(db: D1Database, w: Writer, own: Set<string>, now: Date): Promise<About[]> {
	const places = await placesOf(db, w, now);
	const teams = [...new Set(places.map((p) => p.team))];
	const leads = new Map(
		await Promise.all(teams.map(async (t) => [t, await teamLeads(db, t)] as const))
	);
	const out = new Map<string, About>();
	for (const p of places.sort((a, b) => a.date.localeCompare(b.date))) {
		const key = `${p.date}|${p.team}`;
		const had = out.get(key);
		if (had) {
			if (!had.what.split('; ').includes(p.what)) had.what += `; ${p.what}`;
			continue;
		}
		// Never to yourself: a leader who is on that day writes to the others.
		const to = (leads.get(p.team) ?? []).filter((l) => !own.has(l.address));
		if (!to.length) continue;
		out.set(key, {
			key,
			date: p.date,
			team: p.team,
			what: p.what,
			to,
			leaders: to.map((l) => ({ name: l.name || 'A leader', role: roleWords(p.team) }))
		});
	}
	return [...out.values()];
}

/** Their own address and, for a linked child, the parent or guardian who answers for them. */
const answersTo = (run: Run, w: Writer) => recipientsFor(run, w.key, 'instead');

/** What the form opens with, read only then. */
export async function noteForm(
	db: D1Database,
	env: MemberMailEnv,
	w: Writer,
	now = new Date()
): Promise<NoteForm> {
	const run = await startRun(db, env, now);
	if (!run || !run.controls['leader-note'].enabled)
		return { about: [], off: NOTE_WORDS.off, guardian: false };
	const back = await answersTo(run, w);
	if (!back.length) return { about: [], off: NOTE_WORDS.noAddress, guardian: false };
	const about = await aboutsOf(db, w, new Set(back.map((r) => r.to)), now);
	return {
		about: about.map(({ key, date, what, leaders }) => ({ key, date, what, leaders })),
		off: '',
		guardian: back.some((r) => r.child)
	};
}

export type NoteResult = { ok: boolean; message: string };

/** Send one note. `id` is the form's own, so pressing twice sends once. */
export async function sendNote(
	db: D1Database,
	env: MemberMailEnv,
	w: Writer,
	input: { id: string; about: string; words: string },
	deps: MailDeps = {},
	now = new Date()
): Promise<NoteResult> {
	const no = (message: string): NoteResult => ({ ok: false, message });
	const words = input.words.replace(/\r\n?/g, '\n').trim();
	if (!/^[0-9a-f-]{36}$/.test(input.id)) return no(NOTE_WORDS.failed);
	if (!words) return no(NOTE_WORDS.empty);
	if (words.length > NOTE_MAX) return no(NOTE_WORDS.long);
	const run = await startRun(db, env, now, deps);
	if (!run || !run.controls['leader-note'].enabled) return no(NOTE_WORDS.off);
	const back = await answersTo(run, w);
	if (!back.length) return no(NOTE_WORDS.noAddress);
	const about = (await aboutsOf(db, w, new Set(back.map((r) => r.to)), now)).find(
		(a) => a.key === input.about
	);
	if (!about) return no(NOTE_WORDS.notOn);

	const day = churchTime(now).day;
	const [, claim] = await db.batch([
		db.prepare(`DELETE FROM leader_notes WHERE at < ?`).bind(addDays(day, -KEEP_DAYS)),
		db
			.prepare(
				`INSERT INTO leader_notes (id, at, person, team, on_date) VALUES (?, ?, ?, ?, ?)
				 ON CONFLICT (id) DO NOTHING`
			)
			.bind(input.id, now.toISOString(), w.key, about.team, about.date)
	]);
	if (!claim.meta.changes) return { ok: true, message: NOTE_WORDS.already };
	// Let go of the claim, so the same form can be sent again after a refusal.
	const release = () => db.prepare(`DELETE FROM leader_notes WHERE id = ?`).bind(input.id).run();
	if (!(await takeSelfLimit(db, 'leaderNote', w.key, day))) {
		await release();
		return no(NOTE_WORDS.cap);
	}

	const mail = noteMail(run.origin, {
		name: run.people.find((p) => p.rota === w.key)?.full?.trim() || w.name,
		date: about.date,
		what: about.what,
		words,
		team: roleWords(about.team).replace(/ leader$/, ''),
		guardian: back.some((r) => r.child)
	});
	const sent: string[] = [];
	let limited = false;
	for (const l of about.to) {
		const r = await sendMail(
			env,
			{ ...mail, to: l.address, tag: 'leader-note', replyTo: back.map((b) => b.to) },
			deps
		);
		if (r.ok) sent.push(l.name || 'a leader');
		else if (r.reason === 'limited') limited = true;
	}
	if (!sent.length) {
		await release();
		return no(limited ? NOTE_WORDS.limited : NOTE_WORDS.failed);
	}
	await audit(db, w.key, 'leader-note', {
		team: about.team,
		date: about.date,
		sent: sent.length,
		of: about.to.length
	});
	return {
		ok: true,
		message: `Sent to ${sent.length > 1 ? `${sent.slice(0, -1).join(', ')} and ${sent.at(-1)}` : sent[0]}.`
	};
}

export interface NoteMail {
	name: string;
	date: string;
	what: string;
	words: string;
	/** "AV", "Creative" */
	team: string;
	guardian: boolean;
}

/** The email itself. No unsubscribe and no invite: it is one person writing to their leader. */
export function noteMail(origin: string, i: NoteMail) {
	const { subject, blocks } = leaderNoteBlocks({ origin, ...i });
	const first = i.name.trim().split(/\s+/)[0];
	return memberEmail({
		subject,
		preheader: i.words.replace(/\s+/g, ' ').slice(0, 90),
		label: `${i.team} leaders`,
		heading: subject,
		blocks,
		why: `You get this because you lead the ${i.team} team and ${first} pressed "Email my leader" in the hub.`,
		links: { origin, share: null }
	});
}
