// The people behind "Who to grab" on a help card, today (docs/FEATURE-RULES.md "Gear, faults and
// panic cards"): whoever is on the card's job at the service that is on now (or next), then that
// team's leaders, the ones serving first.
//
// It owns no privacy rule. A name comes from the rota, which everyone with `gear.read` already
// reads. A face and a number come only from `chatPeople`, so from the team directory's own rules,
// and "Write" only where `openDm` would say yes (`chatReach`). Somebody with neither is named with no
// button, and nothing says why. The answer is its own request and is never kept on a phone: /my/help
// is a saved page, and a saved page holds no contact details.
import { jobKeyOf, jobName, jobRecord, SPECIAL_SERVICE } from '#lib/catalog.js';
import { currentService, dayOver, dayServices, type DayService } from '#lib/day-services.js';
import { GEAR_JOBS, type GearJob } from '#lib/gear.js';
import type { HelpListKey, HelpPerson, HelpWho } from '#lib/help-people.js';
import { NOT_NEEDED, type Service } from '#lib/rota-types.js';
import { editorKey } from '#lib/service-order-edit.js';
import { allSlots, parseSlot } from '#lib/slots.js';
import { JOBS, timeWords } from '#lib/team.js';
import { chatReach, type ChatViewer } from './chat.js';
import { chatPeople, type ChatPerson } from './chat-people.js';
import { getMeta, servicesInRange, todayIso } from './db.js';
import { shortLabel } from './teams-screen.js';

/** People on one card: more would be a list to read, not somebody to fetch. */
export const HELP_PEOPLE_MAX = 4;

interface Seat {
	rota: string;
	/** The job's key in the catalogue. */
	job: string;
	/** "on Sound at 9:00 am", "on Photo today". */
	words: string;
}

/** Who sits where at one service: its own seats and the whole day's. */
function seatsAt(rows: readonly Service[], on: DayService): Seat[] {
	return rows
		.filter((r) => on.key === editorKey(r.id, r.special ? SPECIAL_SERVICE : on.name))
		.flatMap((r) =>
			allSlots(r.slots, r.date).flatMap((k) => {
				const rota = (r.slots[k] ?? '').trim();
				const allDay = JOBS[k].service === 'Both services';
				if (!rota || rota === NOT_NEEDED) return [];
				if (!r.special && !allDay && JOBS[k].service !== on.name) return [];
				const job = parseSlot(k)?.job ?? '';
				const when = on.time && !(allDay && !r.special) ? `at ${timeWords(on.time)}` : 'today';
				return [{ rota, job, words: `on ${jobName(job)} ${when}` }];
			})
		);
}

/** The team a card's job belongs to; a card for any job is the booth's. */
const teamOfCard = (job: GearJob | '') => (job ? jobRecord(job)?.team : '') || 'av';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function helpPeople(
	db: D1Database,
	v: ChatViewer,
	opts: {
		salt: string;
		now?: Date;
		/** A live run: its service is the one that is on, whatever the clock says. */
		run?: { serviceId: string; service: string } | null;
	}
): Promise<HelpWho> {
	const now = opts.now ?? new Date();
	const today = todayIso(now);
	const [rows, meta, people] = await Promise.all([
		servicesInRange(db, today, today),
		getMeta(db),
		chatPeople(db, v, opts.salt, now)
	]);
	const day = dayServices(rows, meta?.setup);
	const live = opts.run ? editorKey(opts.run.serviceId, opts.run.service) : '';
	const on =
		day.find((s) => live && s.key === live) ??
		(dayOver(now, today, day) ? null : currentService(now, day));
	const seats = on ? seatsAt(rows, on) : [];
	// Serving at another service today: the likeliest of the rest to be in the building.
	const inToday = new Set(
		on ? rows.flatMap((r) => allSlots(r.slots).map((k) => (r.slots[k] ?? '').trim())) : []
	);

	const lists = new Map<HelpListKey, string[]>();
	for (const job of [...GEAR_JOBS, 'any'] as const) {
		const gear = job === 'any' ? '' : job;
		const onIt = gear ? seats.filter((s) => s.job === jobKeyOf(gear)).map((s) => s.rota) : [];
		const team = teamOfCard(gear);
		const leads = [...people].filter(([, p]) => p.leads.includes(team)).map(([rota]) => rota);
		const here = (rota: string) =>
			seats.some((s) => s.rota === rota) ? 2 : Number(inToday.has(rota));
		leads.sort((a, b) => here(b) - here(a) || a.localeCompare(b, 'en-US', { sensitivity: 'base' }));
		lists.set(
			job,
			[...new Set([...onIt, ...leads])].filter((r) => r !== v.rota).slice(0, HELP_PEOPLE_MAX)
		);
	}

	const reach = await chatReach(db, v, [...new Set([...lists.values()].flat())]);
	// Somebody chat leaves out (a young person while it is for adults) is on the rota all the same, so
	// they are named as the rota names them, with no face, no number and no message.
	const first = (rota: string) => people.get(rota)?.first ?? rota.split(/\s+/)[0];
	const person = (rota: string, job: HelpListKey, beside: string[]): HelpPerson => {
		const p: ChatPerson | undefined = people.get(rota);
		const twin = beside.some((r) => r !== rota && first(r) === first(rota));
		const mine = seats.filter((s) => s.rota === rota);
		const seat = mine.find((s) => job !== 'any' && s.job === jobKeyOf(job)) ?? mine[0];
		const leads = !!p?.leads.includes(teamOfCard(job === 'any' ? '' : job));
		return {
			name: twin ? (p?.name ?? shortLabel(rota)) : first(rota),
			here: leads ? ['Leader', seat?.words].filter(Boolean).join(', ') : capital(seat?.words ?? ''),
			face: p?.face ?? null,
			phone: p?.card?.phone ?? '',
			pid: p && reach.write.has(rota) ? p.pid : ''
		};
	};
	return {
		by: Object.fromEntries(
			[...lists].map(([job, names]) => [job, names.map((r) => person(r, job, names))])
		) as HelpWho['by'],
		ask: reach.ask
	};
}
