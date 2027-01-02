// Sign-ups, one desk at a time (docs/CREATIVE-SPLIT-PLAN.md decision 12, step 2): AV's are those that
// picked a booth job or "Not sure yet", Creative's Photo or Video or "Not sure yet" (`enquiriesFor`),
// the band desk's a band or choir job. The page shows every desk somebody reads as one list
// (enquiries-route.ts). A move is checked against those desks too, so a lead of one team never moves
// another team's. D1 and the audit log only; nobody is emailed.
import { env } from 'cloudflare:workers';
import { can, mayLead, type AnyRole, type LeaderTeam } from '#lib/capabilities.js';
import {
	askedParts,
	bandEnquiries,
	enquiryIsBand,
	contactKind,
	enquiryJobLine,
	enquiryPrefill,
	enquiryTeams,
	enquiryTrainingJob,
	getEnquiry,
	listEnquiries,
	moveEnquiry,
	type Enquiry
} from './enquiries.js';
import { bringStates, placeOf, settleAllBringIns } from './bring-in.js';
import { enquiriesFor } from './creative-desk.js';
import { hubSends } from './mail.js';
import { listPeople, todayIso } from './db.js';
import { enquiryTodos, livePlans, planDays } from './newcomer.js';
import { mayAnswer, type SignupTeam } from '#lib/signups.js';

/** One desk's sign-ups: a Leaders desk, or the band's (the band and the choir). */
export type SignupDesk = LeaderTeam | 'band';

/** Is this sign-up on that desk? */
const onDesk = (e: Enquiry, desk: SignupDesk): boolean =>
	desk === 'band' ? enquiryIsBand(e) : enquiriesFor([e], desk).length > 0;

/** Every desk whose sign-ups this person reads. */
export const signupDesks = (roles: readonly AnyRole[]): SignupDesk[] => [
	...enquiryDesks(roles),
	...(can(roles, 'band.enquiries') ? (['band'] as const) : [])
];
const teamOf = (desk: SignupDesk): SignupTeam =>
	desk === 'band' ? 'worship' : (desk as SignupTeam);

/**
 * The board's data for this desk. The caller has checked `enquiries.read` for the desk, or
 * `band.enquiries` for `band` (the worship leaders' board: band sign-ups only, step 6 of the
 * worship band rota; AV and Creative never list them and it never lists theirs).
 */
export async function enquiryBoard(locals: App.Locals, desk: LeaderTeam | 'band') {
	// What is still to do by hand. Matching an enquiry to the Roster needs rota.read as well.
	// The three reads start together (docs/PERFORMANCE.md "Leaders area, 2026-12-05").
	const matching = desk !== 'band' && can(locals.roles, 'rota.read', desk);
	// The first Sunday's day, job and buddy pickers sit on the card itself (package 6 of the flow
	// audit) for a leader who may plan one; they post to the person page's own `?/plan`.
	const planning = matching && can(locals.roles, 'newcomers.manage');
	// The worship board: catch up any waiting band or choir place first (someone brought in has
	// signed in since), then read what "Bring them in" has done for each card.
	const brings =
		desk === 'band'
			? settleAllBringIns(env.DB, env.BETTER_AUTH_SECRET ?? '').then(() => bringStates(env.DB))
			: null;
	const [all, people, plans, days, brought] = await Promise.all([
		listEnquiries(env.DB, { limit: 200 }),
		matching ? listPeople(env.DB) : null,
		matching ? livePlans(env.DB) : null,
		planning ? planDays(env.DB, todayIso()) : null,
		brings
	]);
	const rows = desk === 'band' ? bandEnquiries(all) : enquiriesFor(all, desk);
	const todos = people && plans ? enquiryTodos(rows, people, plans) : null;
	const onRota = (people ?? [])
		.filter((p) => p.status === 'On rota')
		.map((p) => p.rota)
		.sort((x, y) => x.localeCompare(y));
	return {
		desk,
		firstSunday: days ? { days, onRota } : null,
		// The email to the leaders needs the hub's sender (mail.ts).
		emailOn: hubSends(env),
		enquiries: rows.map((e) => ({
			todo: todos?.get(e.id) ?? null,
			plan: plans?.find((p) => p.person === todos?.get(e.id)?.rota) ?? null,
			suggested: enquiryTrainingJob(e),
			// The worship board's "Bring them in": where they asked to go, what is done, and whether
			// the leader must add an address (a phone sign-up). Null on the AV and Creative boards.
			bring: brought
				? {
						place: placeOf(e),
						done: brought.get(e.id) ?? null,
						needsEmail: contactKind(e.contact) !== 'email'
					}
				: null,
			id: String(e.id),
			stage: e.stage,
			name: e.name,
			// Shown only inside the detail panel.
			contact: e.contact,
			// Their optional question, as typed: also only inside the detail panel.
			question: e.question,
			job: enquiryJobLine(e),
			// The same in parts, for the note a reply starts with.
			asked: askedParts(e),
			when: e.createdAt,
			// Did the email to the three coordinators go? null = it was never tried.
			emailed: e.notify,
			// Who answered or moved them last, and when. Answers given on the Lead page before 2027 kept
			// only the older two columns.
			movedBy: e.stageChangedBy ?? e.handledBy,
			mine: !!locals.rota && (e.stageChangedBy ?? e.handledBy) === locals.rota,
			movedAt: e.stageChangedAt ?? e.handledAt
		}))
	};
}

/** The desks whose sign-ups this person reads: `enquiries.read` asked for each team by name. */
export const enquiryDesks = (roles: readonly AnyRole[]): LeaderTeam[] =>
	(['av', 'creative'] as const).filter((t) => can(roles, 'enquiries.read', t));

type Boards = Awaited<ReturnType<typeof enquiryBoard>>;
export type SignupRow = Boards['enquiries'][number] & { teams: SignupTeam[] };

/**
 * Every sign-up this person reads, each once. One that picked a job on two desks (Camera and Vocals,
 * or "Not sure yet") is a single row that says both, with what each desk knows about it.
 */
export async function signupList(locals: App.Locals, desks: readonly SignupDesk[]) {
	// The reads are the same for every desk, so they are made once (timing.ts).
	const boards = await Promise.all(desks.map((d) => enquiryBoard(locals, d)));
	const rows = new Map<string, SignupRow>();
	for (const b of boards)
		for (const e of b.enquiries) {
			const had = rows.get(e.id);
			rows.set(
				e.id,
				had
					? { ...had, bring: had.bring ?? e.bring, teams: [...had.teams, teamOf(b.desk)] }
					: { ...e, teams: [teamOf(b.desk)] }
			);
		}
	return {
		/** Whose sign-ups this is, for the page's Team menu. */
		teams: desks.map(teamOf),
		signups: [...rows.values()],
		firstSunday: boards.find((b) => b.firstSunday)?.firstSunday ?? null,
		emailOn: hubSends(env)
	};
}

/**
 * Sign-ups waiting on desks this person does not read, as a number for each team: a leader with an
 * empty list learns that somebody is waiting, and the page says who has them. Never a name, and never
 * one that is on their own list too.
 */
export async function waitingElsewhere(
	desks: readonly SignupDesk[]
): Promise<{ team: SignupTeam; waiting: number }[]> {
	const all = await listEnquiries(env.DB, { limit: 200 });
	const theirs = all.filter((e) => e.stage === 'new' && !desks.some((d) => onDesk(e, d)));
	return (['av', 'creative', 'band'] as const)
		.filter((d) => !desks.includes(d))
		.map((d) => ({
			team: teamOf(d),
			// Counted once, for the first team it is for.
			waiting: theirs.filter((e) =>
				d === 'band' ? !enquiryTeams(e).length : enquiryTeams(e)[0] === d
			).length
		}))
		.filter((o) => o.waiting > 0);
}

/**
 * The desks whose sign-ups this person answers (`mayAnswer`): a leader's own teams. A pastor reads AV's
 * and Creative's and moves none of them, on a team of their own or not.
 */
export const answerDesks = (roles: readonly AnyRole[]): SignupDesk[] =>
	signupDesks(roles).filter((d) => mayAnswer(roles, [teamOf(d)]));

/** One sign-up, for whoever reads a desk it is on; null for anybody else, as if it were not there. */
export async function signupFor(roles: readonly AnyRole[], id: unknown): Promise<Enquiry | null> {
	const n = Number(id);
	const e = Number.isInteger(n) && n > 0 ? await getEnquiry(env.DB, n) : null;
	return e && signupDesks(roles).some((d) => onDesk(e, d)) ? e : null;
}

/**
 * What the add form starts with (`?from=<number>`, "Add to the team"): a sign-up's own answers, for
 * whoever reads that sign-up and may add somebody to AV or Creative. The band and the choir add from
 * the sign-up itself (bring-in.ts).
 */
export async function signupPrefill(roles: readonly AnyRole[], id: unknown) {
	if (!can(roles, 'roster.edit') && !mayLead(roles, 'creative')) return null;
	const e = await signupFor(roles, id);
	return e && enquiryTeams(e).length ? enquiryPrefill(e) : null;
}

/** Say where somebody has got to, on any of these desks: a sign-up on none of them is "not there". */
export async function moveOnDesks(
	desks: readonly SignupDesk[],
	f: FormData,
	by: string
): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
	const id = Number(f.get('id'));
	const e = Number.isInteger(id) && id > 0 ? await getEnquiry(env.DB, id) : null;
	if (!e || !desks.some((d) => onDesk(e, d)))
		return { ok: false, status: 404, message: 'That sign-up is not there any more.' };
	return moveEnquiry(env.DB, { id: f.get('id'), stage: f.get('stage') }, by);
}
export const moveOnDesk = (desk: SignupDesk, f: FormData, by: string) => moveOnDesks([desk], f, by);

/**
 * Somebody was added from their sign-up (the add form carries its number): it is done, so it says
 * "Joined" without a second press. Never holds up the add: false when it is not this person's to move.
 */
export async function joinedFrom(roles: readonly AnyRole[], id: unknown, by: string) {
	const e = id ? await signupFor(roles, id) : null;
	if (!e || e.stage === 'joined') return false;
	return (await moveEnquiry(env.DB, { id: e.id, stage: 'joined' }, by)).ok;
}
