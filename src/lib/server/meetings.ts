// Meetings on the server: what a person sees, their "I'll be there / Can't" (D1 only, nothing
// goes to the Sheet and nobody is emailed) and starting a draft. The meetings themselves are
// `documents` rows (kind `meeting`), so drafts, revisions, restore and archive come from
// documents.ts. Callers check the capability first. docs/REFERENCE.md "Notifications".
import { fitsReader, newSlug, type Reader } from '#lib/announcements.js';
import { can, withTeamRoles, type AnyRole } from '#lib/capabilities.js';
import { dataTeamsOf } from '#lib/teams.js';
import {
	isAnswer,
	MEETING_KIND,
	readMeetingMeta,
	type MeetingMeta,
	type RsvpAnswer
} from '#lib/meetings.js';
import { readerFor } from './announcements.js';
import { createDocument, listDocuments, type DocResult } from './documents.js';

export interface Meeting extends MeetingMeta {
	slug: string;
	title: string;
	/** The short note, in the editor's Markdown. */
	note: string;
	publishedAt: string;
}

/**
 * Whose meetings these are: the person's own jobs and services, never "sees everything", so a
 * coordinator is only asked about meetings meant for them. The rota is read only for someone
 * with Sundays (a worship guest's typed name must never borrow a Roster person's jobs).
 */
export async function personalReader(
	db: D1Database,
	rota: string | null,
	roles: readonly AnyRole[],
	today: string
): Promise<Reader> {
	// The worship team by its team roles (accessFor also hands those out for an old grant).
	const held = withTeamRoles(roles);
	const worship = held.includes('worship:member') || held.includes('worship:lead');
	const own =
		rota && can(roles, 'team.enter')
			? await readerFor(db, rota, [], today)
			: { jobs: new Set<string>(), services: new Set<string>() };
	return {
		seesAll: false,
		jobs: own.jobs,
		services: own.services,
		worship,
		teams: new Set(dataTeamsOf(roles))
	};
}

/** Every published meeting with a usable date and times, soonest first. */
export async function liveMeetings(db: D1Database): Promise<Meeting[]> {
	const docs = await listDocuments(db, MEETING_KIND);
	const out: Meeting[] = [];
	for (const d of docs) {
		if (d.status !== 'published' || !d.published) continue;
		const m = readMeetingMeta(d.published.meta);
		if (!m.date || !m.start || !m.end) continue;
		out.push({
			...m,
			slug: d.slug,
			title: d.published.title,
			note: d.published.body,
			publishedAt: d.published.at
		});
	}
	return out.sort((a, b) => `${a.date}${a.start}`.localeCompare(`${b.date}${b.start}`));
}

/** The upcoming meetings meant for this reader. */
export async function meetingsFor(
	db: D1Database,
	reader: Reader,
	today: string
): Promise<Meeting[]> {
	return (await liveMeetings(db)).filter((m) => m.date >= today && fitsReader(m.audience, reader));
}

/** This person's answers, meeting slug to answer. */
export async function rsvpsFor(db: D1Database, person: string): Promise<Map<string, RsvpAnswer>> {
	const { results } = await db
		.prepare(`SELECT meeting, answer FROM meeting_rsvps WHERE person = ?`)
		.bind(person)
		.all<{ meeting: string; answer: string }>();
	return new Map(
		results.filter((r) => isAnswer(r.answer)).map((r) => [r.meeting, r.answer as RsvpAnswer])
	);
}

export type RsvpOutcome = { ok: true; message: string } | { ok: false; message: string };

/**
 * Store "I'll be there" or "Can't". The person is always the viewer's own key; the meeting
 * must be upcoming and meant for them. Answering again changes the answer.
 */
export async function answerMeeting(
	db: D1Database,
	who: { key: string; rota: string | null; roles: readonly AnyRole[] },
	slug: string,
	answer: string,
	today: string,
	now = new Date()
): Promise<RsvpOutcome> {
	if (!who.key || !isAnswer(answer)) return { ok: false, message: 'Pick yes or can’t.' };
	const reader = await personalReader(db, who.rota, who.roles, today);
	// Coordinators see every meeting in the admin list, but answer only from their own.
	const meeting = (await meetingsFor(db, reader, today)).find((m) => m.slug === slug);
	if (!meeting) return { ok: false, message: 'That meeting is not on any more.' };
	await db
		.prepare(
			`INSERT INTO meeting_rsvps (meeting, person, answer, at) VALUES (?, ?, ?, ?)
			 ON CONFLICT (meeting, person) DO UPDATE SET answer = excluded.answer, at = excluded.at`
		)
		.bind(slug, who.key, answer, now.toISOString())
		.run();
	return {
		ok: true,
		message: answer === 'yes' ? 'Great, see you there.' : 'Thanks for letting us know.'
	};
}

/** Who has said what, for the coordinators' list. */
export async function rsvpCounts(
	db: D1Database
): Promise<Map<string, { yes: string[]; no: string[] }>> {
	const { results } = await db
		.prepare(`SELECT meeting, person, answer FROM meeting_rsvps ORDER BY person`)
		.all<{ meeting: string; person: string; answer: string }>();
	const out = new Map<string, { yes: string[]; no: string[] }>();
	for (const r of results) {
		const row = out.get(r.meeting) ?? { yes: [], no: [] };
		// Someone off the rota is keyed by a sign-in id: show no name for them.
		const name = r.person.startsWith('guest:') ? 'Worship team' : r.person;
		(r.answer === 'yes' ? row.yes : row.no).push(name);
		out.set(r.meeting, row);
	}
	return out;
}

/** A new draft meeting with a fresh slug. */
export async function createMeeting(
	db: D1Database,
	title: string,
	by: string,
	now = new Date()
): Promise<DocResult> {
	let r: DocResult = { ok: false, problem: 'slug-taken' };
	for (let i = 0; i < 3 && !r.ok && r.problem === 'slug-taken'; i++) {
		r = await createDocument(
			db,
			{
				kind: MEETING_KIND,
				slug: newSlug(),
				title: title.trim(),
				body: '',
				meta: { date: '', start: '', end: '', place: '', audience: 'all' }
			},
			by,
			now
		);
	}
	return r;
}
