// Whose serving milestone lands on the next service day, for the leaders' "Coming up" row on
// Today (docs/REFERENCE.md "Serving milestones"). Worked out from the services mirror only: the past days
// each person held a job and the next service day they are on. Nothing is stored, nothing is
// emailed, and the caller must hold `thanks.give` (the leaders who can say thanks): a volunteer
// never receives another person's milestone. First names and the milestone words only.
import { milestonesOn } from '#lib/milestones.js';
import { SLOT_KEYS } from '#lib/rota-types.js';
import { todayIso } from './db.js';

const snake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const SLOT_COLUMNS = SLOT_KEYS.map(snake);

export interface ComingMilestone {
	/** Rota name; callers cut it to a first name for display. */
	person: string;
	words: string;
	/** The service day it lands on, yyyy-MM-dd. */
	date: string;
}

export async function milestonesComing(
	db: D1Database,
	today = todayIso()
): Promise<ComingMilestone[]> {
	const { results } = await db
		.prepare(
			`SELECT date, ${SLOT_COLUMNS.join(', ')}, seats FROM services WHERE special = 0 ORDER BY date`
		)
		.all<Record<string, string>>();
	const served = new Map<string, Set<string>>();
	let next = '';
	const nextPeople = new Set<string>();
	for (const r of results) {
		const day = String(r.date).slice(0, 10);
		const extra = Object.values(JSON.parse(r.seats || '{}') as Record<string, string>);
		const names = [...SLOT_COLUMNS.map((c) => r[c] ?? ''), ...extra]
			.map((n) => n.trim())
			.filter((n) => n && n !== '—' && n !== '-');
		if (day < today) {
			for (const n of names) {
				if (!served.has(n)) served.set(n, new Set());
				served.get(n)!.add(day);
			}
		} else {
			if (!next) next = day;
			if (day === next) for (const n of names) nextPeople.add(n);
		}
	}
	if (!next) return [];
	const out: ComingMilestone[] = [];
	for (const person of [...nextPeople].sort()) {
		const days = [...(served.get(person) ?? [])].sort();
		for (const m of milestonesOn(days, next)) out.push({ person, words: m.words, date: next });
	}
	return out;
}
