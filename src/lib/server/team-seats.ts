// "Who's on" for a team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md slice 6): its places on the
// coming dates, filled by that team's own leader. Every write is the rota's own (`runEdit`, then
// `setSlot` and `addSeat` in av-rota.ts), with the same pick list and stale check as an AV job; this
// file decides only whose places a person may read and fill. AV and Creative seats never pass here.
import { fail } from '@sveltejs/kit';
import { catalog, serviceIdOf, serviceKeyOf, serviceName } from '#lib/catalog.js';
import { jobTeam } from '#lib/rota-teams.js';
import type { AnyRole } from '#lib/capabilities.js';
import { NOT_NEEDED, type Person, type Service } from '#lib/rota-types.js';
import type { LeadSeat } from '#lib/service-lead.js';
import {
	everySeat,
	freeSeat,
	parseSlot,
	personIn,
	servicesOn,
	storedServices,
	slotTeam,
	teamSeats
} from '#lib/slots.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
import { addedTeamPeople, seatPool } from './added-team-people.js';
import { runEdit, type EditDeps } from './admin-actions.js';
import { ADMIN_WEEKS } from './admin-data.js';
import { confirmationsFor } from './confirmations.js';
import { addDays, listPeople, servicesInRange, withTeamSeats } from './db.js';
import { requireCan } from './guards.js';
import { personKey } from './person-key.js';
import { recording } from './recorded-answers.js';
import { declinesFor } from './requests.js';
import type { RecordInfo } from '#lib/recorded.js';
import { partId, saidYes, seatTeams } from './team-part.js';
import { seatTold } from './told.js';

export interface SeatRow {
	slot: string;
	job: string;
	/** "Contemporary", or "All day". */
	when: string;
	person: string;
	/** They said "I'll be there". */
	yes: boolean;
	/** They have something else that day, and have not handed the place back. */
	busy: boolean;
	options: { value: string; label: string }[];
	/** Who said they can't, while the place is open ('' nobody). */
	saidNo: string;
	/** Writing down the answer of who is on it, or who said no (recorded-answers.ts). */
	record?: RecordInfo;
}
export interface SeatDay {
	id: string;
	date: string;
	/** A special service's own name, '' on an ordinary Sunday. */
	note: string;
	seats: SeatRow[];
	/** What "Add a place" offers: `<part> <job>`, in words. */
	add: { value: string; label: string }[];
}

/**
 * Away that day, or on another place. Which of the two, and which job, is not this leader's to
 * know: the page only ever gets yes or no.
 */
const isBusy = (row: Service, rota: string, slot: string): boolean =>
	row.away.includes(rota) || everySeat(row).some((k) => k !== slot && personIn(row, k) === rota);

interface Mark {
	job: string;
	name: string;
	value: string;
}
const allMarks = (db: D1Database) =>
	db
		.prepare(`SELECT job, name, value FROM job_marks`)
		.all<Mark>()
		.then((r) => r.results);
/** Who is marked for one job: full name to mark. */
const marksOf = (marks: readonly Mark[], job: string): Map<string, string> =>
	new Map(marks.filter((m) => m.job === job).map((m) => [m.name.trim(), m.value]));

/**
 * People marked for a job of each team who are in no pick list, because the Roster has no email for
 * them and a seat would never reach them. Named on the team's job list.
 */
export async function unseenByTeam(
	db: D1Database,
	teams: readonly TeamId[],
	today: string
): Promise<Record<string, string[]>> {
	if (!teams.length) return {};
	const [people, members, marks] = await Promise.all([
		listPeople(db),
		addedTeamPeople(db, teams),
		allMarks(db)
	]);
	return Object.fromEntries(
		teams.map((team) => {
			const jobs = catalog().jobs.filter((j) => j.team === team && !j.retired);
			const names = jobs.flatMap((j) =>
				seatPool(people, members[team], marksOf(marks, j.key), today).unseen.map((p) => p.rota)
			);
			return [team, [...new Set(names)]];
		})
	);
}

export async function teamSeatDays(
	db: D1Database,
	team: TeamId,
	today: string,
	/** Who is looking (`personKey`): their own place is never one to record. */
	viewer = ''
) {
	const jobs = catalog().jobs.filter((j) => j.team === team && !j.retired);
	const [rows, people, members, marks] = await Promise.all([
		servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1)).then((r) =>
			withTeamSeats(db, r)
		),
		listPeople(db),
		addedTeamPeople(db, [team]),
		allMarks(db)
	]);
	const ids = rows.map((r) => r.id);
	const [confirms, declines, rec] = await Promise.all([
		confirmationsFor(db, ids.map(partId)),
		declinesFor(db, ids),
		recording(db, ids, viewer)
	]);
	const pools = jobs.map((j) => {
		return [j.key, seatPool(people, members[team], marksOf(marks, j.key), today)] as const;
	});
	const pool = new Map(pools.map(([key, p]) => [key, p.can]));
	const days = rows.map((r): SeatDay => {
		const seats = teamSeats(r, team, r.date).map((slot): SeatRow => {
			const s = parseSlot(slot)!;
			const person = personIn(r, slot) ?? '';
			const saidNo = person ? '' : (declines.get(`${r.id}:${slot}`)?.person ?? '');
			return {
				slot,
				saidNo,
				record: rec(r.id, slot, person || saidNo, [team]).record,
				job: SLOT_INFO[slot].job,
				when:
					s.part === 'day'
						? 'All day'
						: serviceName(serviceIdOf(s.part), r.special ? undefined : r.date),
				person,
				yes: !!person && saidYes(confirms, r.id, person, slot),
				busy: !!person && isBusy(r, person, slot),
				options: [
					{ value: '', label: 'Needed' },
					...(pool.get(s.job) ?? []).map((p) => {
						// Beside the names still to choose from, never the one already in the place.
						const busy = p.rota !== person && isBusy(r, p.rota, slot);
						return { value: p.rota, label: busy ? `${p.rota} (busy that day)` : p.rota };
					}),
					{ value: NOT_NEEDED, label: 'Take this place away' }
				]
			};
		});
		const parts = r.special ? storedServices(r.slots).slice(0, 1) : servicesOn(r.slots, r.date);
		const add = jobs.flatMap((j) =>
			j.dayWide
				? freeSeat(r.teamSlots ?? {}, 'day', j.key)
					? [{ value: `day ${j.key}`, label: `${j.name}, all day` }]
					: []
				: parts
						.filter((name) => freeSeat(r.teamSlots ?? {}, serviceKeyOf(name), j.key))
						.map((name) => ({
							value: `${serviceKeyOf(name)} ${j.key}`,
							label: r.special ? j.name : `${j.name}, ${serviceName(name, r.date)}`
						}))
		);
		return {
			id: r.id,
			date: r.date,
			note: r.special ? r.note || 'Special service' : '',
			seats,
			add
		};
	});
	return {
		team,
		name: TEAM_LABELS[team] ?? team,
		jobs: jobs.length,
		/** The team has someone who can be put on at least one of its jobs. */
		anyone: [...pool.values()].some((p) => p.length > 0),
		/** Trained, and not offered: they have no way to sign in and see a date (`seatPool`). */
		unseen: [...new Set(pools.flatMap(([, p]) => p.unseen.map((x) => x.rota)))],
		days
	};
}

/**
 * The places this person may fill on one date, for the Fill panel of the service page: the same
 * teams (`seatTeams`), pool (`seatPool`) and "busy" as "Who's on". Only people the write would
 * accept are named; someone busy that day is under the fold, and why is not said.
 */
export async function teamLeadSeats(
	db: D1Database,
	roles: readonly AnyRole[],
	plain: readonly Service[],
	today: string
): Promise<LeadSeat[]> {
	const teams = seatTeams(roles);
	if (!teams.length) return [];
	const rows = await withTeamSeats(db, plain);
	const places = rows.flatMap((r) =>
		teamSeats(r, undefined, r.date).flatMap((slot) => {
			const team = slotTeam(slot);
			return teams.includes(team) ? [{ r, slot, team }] : [];
		})
	);
	if (!places.length) return [];
	const [people, members, marks] = await Promise.all([
		listPeople(db),
		addedTeamPeople(db, teams),
		allMarks(db)
	]);
	return places.map(({ r, slot, team }): LeadSeat => {
		const person = personIn(r, slot) ?? '';
		const by = marksOf(marks, parseSlot(slot)!.job);
		const can = seatPool(people, members[team], by, today).can.filter((p) => p.rota !== person);
		const free = can.filter((p) => !isBusy(r, p.rota, slot));
		const learning = (p: Person) => !/^trained/i.test((by.get(p.full.trim()) ?? '').trim());
		return {
			key: `${r.id}|${slot}`,
			team,
			own: true,
			rowId: r.id,
			slot,
			band: null,
			person,
			candidates: free
				.map((p) => ({
					name: p.rota,
					label: p.rota,
					why: [learning(p) ? 'Learning' : 'Trained'],
					lastServed: null,
					learning: learning(p),
					warnings: []
				}))
				.sort((a, b) => Number(a.learning) - Number(b.learning) || a.name.localeCompare(b.name)),
			others: can
				.filter((p) => !free.includes(p))
				.map((p) => ({ name: p.rota, label: p.rota, why: 'Busy that day' })),
			ask: null,
			pick: '',
			saidNo: ''
		};
	});
}

const NOT_YOURS = "That job is another team's. Its own leader fills it.";

/** `?/slot` and `?/seat`: one place filled, emptied or taken away, and one more place on a date. */
export function teamSeatActions(deps: () => EditDeps) {
	const act =
		(kind: 'slot' | 'seat') =>
		async ({ request, locals, url }: { request: Request; locals: App.Locals; url: URL }) => {
			const form = await request.formData();
			const text = (k: string) => String(form.get(k) ?? '');
			const team =
				kind === 'slot' ? slotTeam(text('slot')) : jobTeam(text('seat').split(' ')[1] ?? '');
			// The place's own team decides, never a field that names one.
			if (!seatTeams(locals.roles).includes(team)) return fail(403, { message: NOT_YOURS });
			requireCan(locals, 'rota.edit', url, team);
			const by = locals.rota || personKey(locals);
			const d = deps();
			const r = await runEdit(kind, form, by, d);
			if (!r.ok) {
				const { status, ...data } = r;
				return fail(status, data);
			}
			if (kind !== 'slot') return r;
			const told = await seatTold(d, by, {
				id: text('id'),
				slot: text('slot'),
				was: text('expected'),
				now: text('value')
			});
			return { ...r, told };
		};
	return { slot: act('slot'), seat: act('seat') };
}
