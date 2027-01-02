// Adding a worship sign-up to the band or the choir (flow audit package 6, docs/REFERENCE.md "Worship
// band rota"): a worship leader's "Add to the band" on the sign-ups page does what used to take three
// pages. It gives the worship role (the same write as a lead's "Your team", team-admin.ts
// addMember, so the same checks apply), then puts them in the band or choir they asked for. Someone
// off the Roster has no key until they sign in (`guest:<sign-in id>`), so the place waits in
// `bring_ins` and is made at their first sign-in (auth.ts session hook) or the next time a leader
// opens the board. Nothing is emailed and nothing is deleted; every step is audited.
//
// `worshipSignups` is the one read of new worship sign-ups (no names, no contact details): the
// worship Overview's "Band needs you", For you and the Worship Needs you all count from it.
import { can, type AnyRole } from '#lib/capabilities.js';
import { isBandJob } from '#lib/band-jobs.js';
import { cleanEmail, isEligible } from './access.js';
import { setBandMember } from './band-rota.js';
import { putOnChoir } from './choir.js';
import { audit, listPeople } from './db.js';
import {
	contactKind,
	enquiryIsBand,
	getEnquiry,
	jobListWords,
	moveEnquiry,
	type Enquiry,
	type EnquiryJob
} from './enquiries.js';
import { addMember } from './team-admin.js';
import { personKeyOf } from './teams-screen.js';

export type BringPlace = 'band' | 'choir' | 'both';

/** Where a sign-up asked to be: the choir, the band (any instrument or voice), or both. */
export function placeOf(e: Pick<Enquiry, 'job' | 'jobs'>): BringPlace {
	const jobs = (e.jobs?.length ? e.jobs : [e.job]).filter(isBandJob);
	const choir = jobs.includes('choir');
	const band = jobs.some((j) => j !== 'choir');
	return choir && band ? 'both' : choir ? 'choir' : 'band';
}

export const PLACE_WORDS: Record<BringPlace, string> = {
	band: 'the band',
	choir: 'the choir',
	both: 'the band and the choir'
};

export interface WorshipSignup {
	id: number;
	at: string;
	/** The jobs in words ("Keys and The choir"). Never a contact. */
	jobs: string;
	/** Their name, only when a leaders-only reader asks for it (`names`); never in a count. */
	name?: string;
}

/** New worship sign-ups (stage New), newest first. No names or contact details leave here. */
export async function worshipSignups(
	db: D1Database,
	limit = 20,
	opts: { names?: boolean } = {}
): Promise<WorshipSignup[]> {
	const { results } = await db
		.prepare(
			`SELECT id, created_at, name, job, jobs FROM enquiries WHERE stage = 'new'
			 ORDER BY created_at DESC, id DESC LIMIT 60`
		)
		.all<{ id: number; created_at: string; name: string; job: string; jobs: string | null }>()
		.catch(() => ({
			results: [] as { id: number; created_at: string; name: string; job: string; jobs: null }[]
		}));
	return results
		.map((r) => ({ ...r, list: (r.jobs ? r.jobs.split(',') : [r.job]) as EnquiryJob[] }))
		.filter((r) => enquiryIsBand({ job: r.job, jobs: r.list }))
		.slice(0, limit)
		.map((r) => ({
			id: r.id,
			at: r.created_at,
			jobs: jobListWords(r.list.filter(isBandJob)),
			...(opts.names ? { name: r.name } : {})
		}));
}

export interface BringState {
	place: BringPlace;
	/** Set once the band or choir place is made. */
	placed: boolean;
}

/** What "Add to the band" has done for these sign-ups, by id. */
export async function bringStates(db: D1Database): Promise<Map<number, BringState>> {
	const { results } = await db
		.prepare(`SELECT enquiry_id, place, placed_at FROM bring_ins`)
		.all<{ enquiry_id: number; place: BringPlace; placed_at: string | null }>()
		.catch(() => ({ results: [] as { enquiry_id: number; place: BringPlace; placed_at: null }[] }));
	return new Map(
		results.map((r) => [r.enquiry_id, { place: r.place, placed: r.placed_at !== null }])
	);
}

export type BringResult =
	| { ok: true; message: string }
	| { ok: false; status: 400 | 403 | 404 | 409; message: string; field?: string };

const norm = (s: string) => s.trim().toLowerCase();

/**
 * "Add to the band" (or the choir). `band.enquiries` to press it; the role write is a team lead's own (addMember
 * checks `teams.lead` and the worship team), and the place needs `band.people` (band) or
 * `choir.manage` (choir), checked here so nobody makes a place they could not make by hand.
 */
export async function bringIn(
	db: D1Database,
	actor: { rota: string; roles: readonly AnyRole[]; by: string },
	input: { id: unknown; email?: unknown },
	salt: string,
	now = new Date()
): Promise<BringResult> {
	if (!can(actor.roles, 'band.enquiries'))
		return {
			ok: false,
			status: 403,
			message: 'Only the worship leaders can add somebody from here.'
		};
	const id = Number(input.id);
	const e = Number.isInteger(id) && id > 0 ? await getEnquiry(db, id) : null;
	if (!e || !enquiryIsBand(e))
		return { ok: false, status: 404, message: 'That sign-up is not there any more.' };
	if (e.stage === 'closed')
		return { ok: false, status: 400, message: 'They are not going ahead, so they were not added.' };
	const place = placeOf(e);
	const mayPlace =
		(place !== 'choir' ? can(actor.roles, 'band.people') : true) &&
		(place !== 'band' ? can(actor.roles, 'choir.manage') : true);
	if (!mayPlace)
		return {
			ok: false,
			status: 403,
			message: `Only a leader who keeps ${PLACE_WORDS[place]} can add them.`
		};
	const email = cleanEmail(contactKind(e.contact) === 'email' ? e.contact : input.email);
	if (!email)
		return {
			ok: false,
			status: 400,
			field: 'email',
			message: 'They gave a phone number. Add their email address, so they can sign in.'
		};
	const people = await listPeople(db);
	const onRoster = people.find((p) => norm(p.email) === email && isEligible(p));
	if (!onRoster) {
		// The "Your team" write, word for word: a worship member by name and address.
		const r = await addMember(
			db,
			{ rota: actor.rota, roles: actor.roles, short: true },
			{ name: e.name, email, team: 'worship', level: 'member' }
		);
		if (!r.ok && r.status !== 409) return r;
	}
	const at = now.toISOString();
	await db
		.prepare(
			`INSERT INTO bring_ins (enquiry_id, email, place, created_at, created_by)
			 VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (enquiry_id) DO UPDATE SET email = ?2, place = ?3 WHERE placed_at IS NULL`
		)
		.bind(e.id, email, place, at, actor.by)
		.run();
	await audit(db, actor.by, 'bring-in', { enquiry: e.id, place });
	// They are on the team, so their sign-up is done: nobody has to say so a second time.
	if (e.stage !== 'joined') await moveEnquiry(db, { id: e.id, stage: 'joined' }, actor.by, now);
	const placed = await settleBringIn(db, email, salt, now);
	const first = e.name.trim().split(/\s+/)[0] || 'They';
	return {
		ok: true,
		message: placed
			? `${first} is on the worship team and in ${PLACE_WORDS[place]}.`
			: `${first} is on the worship team. They go into ${PLACE_WORDS[place]} when they first sign in.`
	};
}

/**
 * Make any waiting band or choir place for this address, once the person has a key: their Roster
 * name (On rota with this email), else their sign-in id. Returns how many places were made.
 * Safe to call often: with nothing waiting it is one small read.
 */
export async function settleBringIn(
	db: D1Database,
	email: string | null | undefined,
	salt: string,
	now = new Date()
): Promise<number> {
	const address = cleanEmail(email);
	if (!address) return 0;
	const { results } = await db
		.prepare(
			`SELECT enquiry_id, place, created_by FROM bring_ins WHERE email = ? AND placed_at IS NULL`
		)
		.bind(address)
		.all<{ enquiry_id: number; place: BringPlace; created_by: string }>()
		.catch(() => ({
			results: [] as { enquiry_id: number; place: BringPlace; created_by: string }[]
		}));
	if (!results.length) return 0;
	const rosterP = (await listPeople(db)).find((p) => norm(p.email) === address && isEligible(p));
	let person = rosterP?.rota ?? '';
	if (!person) {
		const u = await db
			.prepare(`SELECT id FROM "user" WHERE lower(email) = ?`)
			.bind(address)
			.first<{ id: string }>()
			.catch(() => null);
		if (!u) return 0;
		person = `guest:${u.id}`;
	}
	let made = 0;
	for (const r of results) {
		if (r.place !== 'choir') {
			const b = await setBandMember(db, {
				rota: person,
				on: true,
				expected: false,
				by: r.created_by,
				now
			});
			// Already in the band reads as stale-but-on: that is the place made.
			if (!b.ok && !(b.reason === 'stale' && b.now)) continue;
		}
		if (r.place !== 'band') {
			const c = await putOnChoir(db, { person, salt, by: r.created_by, now });
			if (!c.ok) continue;
		}
		await db
			.prepare(`UPDATE bring_ins SET placed_at = ?1, placed_as = ?2 WHERE enquiry_id = ?3`)
			.bind(now.toISOString(), await personKeyOf(salt, person), r.enquiry_id)
			.run();
		made++;
	}
	return made;
}

/** Every waiting place whose person can now be keyed (the board's load: a catch-up, never a scan of people). */
export async function settleAllBringIns(db: D1Database, salt: string): Promise<number> {
	const { results } = await db
		.prepare(`SELECT DISTINCT email FROM bring_ins WHERE placed_at IS NULL LIMIT 50`)
		.all<{ email: string }>()
		.catch(() => ({ results: [] as { email: string }[] }));
	let n = 0;
	for (const r of results) n += await settleBringIn(db, r.email, salt);
	return n;
}
