// Creative rota health (docs/CREATIVE-SPLIT-PLAN.md step 2, docs/REFERENCE.md "Creative leaders'
// desk"): each Creative rota person's Photo and Video load and the bench for each job, through the
// AV rota health's own definitions (rota-health.ts: `paceOf`, `shortChance`, `awayRate`,
// `onRotaFrom`'s "until" rule). Pure. Own team only; no contacts, no away dates by name.
import { NOT_NEEDED, type Person, type Service, type Training } from '#lib/rota-types.js';
import { TRAINING_INFO } from '#lib/admin-info.js';
import { awayRate, paceOf, shortChance, type Pace } from '#lib/rota-health.js';
import { trainingRow } from '#lib/training-row.js';
import { CREATIVE_TRAINING_JOBS, slotTeam } from '#lib/rota-teams.js';
import { allSlots, trainingJobOf } from '#lib/slots.js';

export interface CreativeLoad {
	rota: string;
	/** Photo or Video Sundays in the last 52 weeks, and the share of those service days. */
	served: number;
	share: number;
	pace: Pace;
	/** Photo or Video Sundays booked from today. */
	ahead: number;
	maxPerMonth: number | null;
	/** Their busiest month in the last 52 weeks is over the most a month they gave. */
	overMax: boolean;
}

export interface CreativeBench {
	job: (typeof CREATIVE_TRAINING_JOBS)[number];
	label: string;
	trained: number;
	learning: number;
	/** Sundays in the last 52 weeks that had someone on this job. */
	covered: number;
	/** Trained people for each to do about 1 Sunday in 3 (one a Sunday, as on the AV bench). */
	needed: number;
	/** Chance a Sunday has nobody trained free for it, at the real away rate. */
	short: number;
}

export interface CreativeHealth {
	serviceDays: number;
	people: CreativeLoad[];
	bench: CreativeBench[];
}

const norm = (v: unknown) =>
	String(v ?? '')
		.trim()
		.toLowerCase();
const holds = (v: string | undefined) => !!v && v.trim() !== '' && v.trim() !== NOT_NEEDED;

export function creativeHealth(
	services: readonly Service[],
	people: readonly Person[],
	training: readonly Training[],
	today: string,
	since: string,
	/** The Creative team's rota names (rota-teams.ts creativeTeam); without it, Roster S only. */
	members?: ReadonlySet<string>
): CreativeHealth {
	const team = people.filter(
		(p) => (members ? members.has(p.rota) : p.creativeRota) && !(p.until && p.until < today)
	);
	const days = [
		...new Set(
			services.filter((s) => !s.special && s.date >= since && s.date < today).map((s) => s.date)
		)
	];
	const byPerson = new Map<string, { past: string[]; ahead: number }>();
	const covered = new Map<string, Set<string>>();
	for (const s of services) {
		for (const k of allSlots(s.slots).filter((x) => slotTeam(x) === 'creative')) {
			const v = s.slots[k];
			const job = trainingJobOf(k);
			if (!holds(v)) continue;
			const rec = byPerson.get(v!) ?? { past: [], ahead: 0 };
			if (s.date >= today) rec.ahead++;
			else if (s.date >= since) {
				rec.past.push(s.date);
				covered.set(job, (covered.get(job) ?? new Set()).add(s.date));
			}
			byPerson.set(v!, rec);
		}
	}
	const loads: CreativeLoad[] = team.map((p) => {
		const rec = byPerson.get(p.rota) ?? { past: [], ahead: 0 };
		const served = new Set(rec.past).size;
		const months = new Map<string, number>();
		for (const d of new Set(rec.past))
			months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + 1);
		const busiest = Math.max(0, ...months.values());
		const max = Number.parseInt(p.maxPerMonth ?? '', 10);
		const maxPerMonth = Number.isFinite(max) && max > 0 ? max : null;
		const share = days.length ? served / days.length : 0;
		return {
			rota: p.rota,
			served,
			share,
			pace: paceOf(share),
			ahead: rec.ahead,
			maxPerMonth,
			overMax: !!(maxPerMonth && busiest > maxPerMonth)
		};
	});
	loads.sort((a, b) => b.served - a.served || a.rota.localeCompare(b.rota));
	const q = awayRate([...services], days, team.length);
	const bench = CREATIVE_TRAINING_JOBS.map((job) => {
		const vals = team.map((p) => norm(trainingRow(training, p)?.[job]));
		const trained = vals.filter((v) => v === 'trained').length;
		return {
			job,
			label: TRAINING_INFO[job].job,
			trained,
			learning: vals.filter((v) => v.startsWith('training') || v.startsWith('learning')).length,
			covered: covered.get(job)?.size ?? 0,
			needed: 3,
			short: shortChance(trained, 1, q)
		};
	});
	return { serviceDays: days.length, people: loads, bench };
}
