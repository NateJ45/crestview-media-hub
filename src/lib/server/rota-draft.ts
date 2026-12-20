// The draft rota helper's reads and its one write (docs/REFERENCE.md "Draft rota helper"). The plan is
// built on request and stored nowhere. Accepting a suggestion is a normal fillOpenSlot (setSlot
// with expected ''), one job at a time, even for a whole Sunday.
import { placeOn } from '#lib/service-words.js';
import {
	DRAFT_WEEK_CHOICES,
	FAIR_DAYS,
	draftPlan,
	stillValid,
	type DraftInput
} from '#lib/rota-draft.js';
import { finishedToday } from '#lib/service-day.js';
import { SLOT_INFO } from '#lib/admin-info.js';
import { longDate } from '#lib/team.js';
import { fillOpenSlot, type EditDeps } from './admin-actions.js';
import { addDays, getMeta, listPeople, listTraining, servicesInRange } from './db.js';
import { withHubWishes } from './away-dates.js';

export const rangeOf = (v: unknown): number =>
	DRAFT_WEEK_CHOICES.find((n) => String(n) === String(v)) ?? DRAFT_WEEK_CHOICES[0];

/** Live newcomer plans with a buddy: newcomer to buddy (rota names). */
async function buddiesNow(db: D1Database): Promise<Record<string, string>> {
	const { results } = await db
		.prepare(`SELECT person, buddy FROM shadow_plans WHERE ended_at IS NULL AND buddy <> ''`)
		.all<{ person: string; buddy: string }>();
	return Object.fromEntries(results.map((r) => [r.person, r.buddy]));
}

/** The next `weeks` weeks from today, leaving out a Sunday that is already over. */
export async function draftInput(
	db: D1Database,
	today: string,
	weeks: number,
	now = new Date()
): Promise<DraftInput> {
	const to = addDays(today, weeks * 7 - 1);
	const [all, people, training, meta, buddies] = await Promise.all([
		servicesInRange(db, addDays(today, -FAIR_DAYS), to),
		// The hub's "never" weeks join the Roster's (away dates join in db.ts).
		listPeople(db).then((p) => withHubWishes(db, p)),
		listTraining(db),
		getMeta(db),
		buddiesNow(db)
	]);
	const over = all.some((r) => r.date === today && finishedToday(now, r, meta?.setup));
	return {
		rows: all,
		people,
		training,
		buddies,
		from: over ? addDays(today, 1) : today,
		to
	};
}

export interface DraftDay {
	date: string;
	label: string;
	slots: (ReturnType<typeof draftPlan>[number] & {
		job: string;
		service: string;
		/** A special service's own name; its places sit on the usual seats. */
		place?: string;
		tone: string;
	})[];
}

export async function draftHelper(db: D1Database, today: string, weeks: number, now = new Date()) {
	const plan = draftPlan(await draftInput(db, today, weeks, now));
	const out: DraftDay[] = [];
	for (const s of plan) {
		let day = out.at(-1);
		if (day?.date !== s.date) {
			day = { date: s.date, label: longDate(s.date), slots: [] };
			out.push(day);
		}
		const info = SLOT_INFO[s.slot];
		day.slots.push({
			...s,
			job: info.job,
			service: info.service,
			place: placeOn(s),
			tone: info.tone
		});
	}
	return {
		weeks,
		days: out,
		open: plan.length,
		suggested: plan.filter((s) => s.pick).length
	};
}

export interface Pick {
	serviceId: string;
	slot: string;
	person: string;
}

export interface Accepted {
	ok: boolean;
	message: string;
	/** `serviceId:slot` of each job the Sheet took. */
	filled: string[];
}

/** Put the accepted suggestions in, one setSlot each, skipping any that no longer fits. */
export async function acceptPicks(
	deps: EditDeps,
	by: string,
	picks: Pick[],
	today: string,
	now = new Date()
): Promise<Accepted> {
	if (!picks.length) return { ok: false, message: 'Nothing was picked.', filled: [] };
	const input = await draftInput(deps.db, today, DRAFT_WEEK_CHOICES.at(-1)!, now);
	const valid = stillValid(input, picks);
	const filled: string[] = [];
	const problems: string[] = [];
	for (const [i, p] of picks.entries()) {
		if (!valid[i]) {
			problems.push(`${p.person} no longer fits one of those jobs.`);
			continue;
		}
		const r = await fillOpenSlot(deps, by, { id: p.serviceId, slot: p.slot, person: p.person });
		if (r.ok) filled.push(`${p.serviceId}:${p.slot}`);
		else {
			problems.push(r.message);
			// The Sheet is not answering: do not keep trying the rest.
			if (r.status === 503) break;
		}
	}
	const done = filled.length
		? picks.length === 1
			? `${picks[0].person} is on the rota. It shows here in a few seconds.`
			: `${filled.length} of ${picks.length} saved to the rota.`
		: '';
	return {
		ok: !problems.length,
		message: [done, problems[0]].filter(Boolean).join(' '),
		filled
	};
}
