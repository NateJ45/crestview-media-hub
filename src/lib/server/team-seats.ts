// "Who's on" for a team added in the hub (docs/TEAMS-AS-DATA-AUDIT.md slice 6): its places on the
// coming dates, filled by that team's own leader. Every write is the rota's own (`runEdit`, then
// `setSlot` and `addSeat` in av-rota.ts), with the same pick list and stale check as an AV job; this
// file decides only whose places a person may read and fill. AV and Creative seats never pass here.
import { fail } from '@sveltejs/kit';
import { can, type AnyRole } from '#lib/capabilities.js';
import { catalog, serviceIdOf, serviceKeyOf, serviceName } from '#lib/catalog.js';
import { jobTeam } from '#lib/rota-teams.js';
import { NOT_NEEDED, type Service } from '#lib/rota-types.js';
import { allSlots, freeSeat, parseSlot, servicesOn, slotTeam, teamSeats } from '#lib/slots.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { addedJobTeams } from '#lib/team-reach.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';
import { addedTeamPeople, seatPool } from './added-team-people.js';
import { runEdit, type EditDeps } from './admin-actions.js';
import { ADMIN_WEEKS } from './admin-data.js';
import { confirmationsFor, isConfirmed } from './confirmations.js';
import { addDays, listPeople, servicesInRange } from './db.js';
import { requireCan } from './guards.js';
import { personKey } from './person-key.js';

/** The teams added in the hub whose places this person fills: their own, every one for an admin. */
export const seatTeams = (roles: readonly AnyRole[]): TeamId[] =>
	addedJobTeams().filter((t) => can(roles, 'rota.edit', t));

export interface SeatRow {
	slot: string;
	job: string;
	/** "Contemporary", or "All day". */
	when: string;
	person: string;
	/** They said "I'll be there". */
	yes: boolean;
	options: { value: string; label: string }[];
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

/** Why someone on the list may not suit this date, said beside the name; '' when nothing does. */
function busyWords(row: Service, rota: string, slot: string): string {
	if (row.away.includes(rota)) return 'away';
	const other = allSlots(row.slots).find((k) => k !== slot && row.slots[k] === rota);
	return other ? `on ${SLOT_INFO[other].job}` : '';
}

export async function teamSeatDays(db: D1Database, team: TeamId, today: string) {
	const jobs = catalog().jobs.filter((j) => j.team === team && !j.retired);
	const [rows, people, members, marks] = await Promise.all([
		servicesInRange(db, today, addDays(today, ADMIN_WEEKS * 7 - 1)),
		listPeople(db),
		addedTeamPeople(db, [team]),
		db.prepare(`SELECT job, name, value FROM job_marks`).all<{
			job: string;
			name: string;
			value: string;
		}>()
	]);
	const confirms = await confirmationsFor(
		db,
		rows.map((r) => r.id)
	);
	const pools = jobs.map((j) => {
		const mine = marks.results.filter((m) => m.job === j.key);
		const by = new Map(mine.map((m) => [m.name.trim(), m.value]));
		return [j.key, seatPool(people, members[team], by, today)] as const;
	});
	const pool = new Map(pools.map(([key, p]) => [key, p.can]));
	const days = rows.map((r): SeatDay => {
		const seats = teamSeats(r.slots, team).map((slot): SeatRow => {
			const s = parseSlot(slot)!;
			const person = r.slots[slot] ?? '';
			return {
				slot,
				job: SLOT_INFO[slot].job,
				when: s.part === 'day' ? 'All day' : serviceName(serviceIdOf(s.part)),
				person,
				yes:
					!!person &&
					isConfirmed(
						r,
						person,
						confirms.find((c) => c.serviceId === r.id && c.person === person)
					),
				options: [
					{ value: '', label: 'Needed' },
					...(pool.get(s.job) ?? []).map((p) => {
						// Beside the names still to choose from, never the one already in the place.
						const why = p.rota === person ? '' : busyWords(r, p.rota, slot);
						return { value: p.rota, label: why ? `${p.rota} (${why})` : p.rota };
					}),
					{ value: NOT_NEEDED, label: 'Take this place away' }
				]
			};
		});
		const parts = r.special ? servicesOn(r.slots).slice(0, 1) : servicesOn(r.slots);
		const add = jobs.flatMap((j) =>
			j.dayWide
				? freeSeat(r.slots, 'day', j.key)
					? [{ value: `day ${j.key}`, label: `${j.name}, all day` }]
					: []
				: parts
						.filter((name) => freeSeat(r.slots, serviceKeyOf(name), j.key))
						.map((name) => ({
							value: `${serviceKeyOf(name)} ${j.key}`,
							label: r.special ? j.name : `${j.name}, ${serviceName(name)}`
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
		/** Trained, and not offered: they have no home page to see a date on (`seatPool`). */
		unseen: [...new Set(pools.flatMap(([, p]) => p.unseen.map((x) => x.rota)))],
		days
	};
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
			const r = await runEdit(kind, form, locals.rota || personKey(locals), deps());
			if (r.ok) return r;
			const { status, ...data } = r;
			return fail(status, data);
		};
	return { slot: act('slot'), seat: act('seat') };
}
