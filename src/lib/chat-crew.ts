// Sunday crew rooms (team chat step 3, docs/CHAT-PLAN.md "4. Sunday rooms", docs/REFERENCE.md "Team chat"):
// the pure parts. One room per service per date, `sunday:<date>:<service>`. Who is in it and
// what its cover lines say are worked out from the rota mirror every time it is read; nothing
// about membership is stored. Phases come only from `crewRoomPhase` (service-day.ts).
//
// Never here: who said "I can't make it", a time compared by hand, a name beyond the crew's own
// slots. Server side: src/lib/server/chat-crew.ts (reads the mirror, never a chat table).
import { roomOf, serviceName, jobName } from './catalog.js';
import { NOT_NEEDED, type SlotKey, type Slots } from '#lib/rota-types.js';
import { allSlots, serviceSlots, isTeamSeat } from '#lib/slots.js';
import { JOBS, dayDate, shortDate, type JobTone, type ServiceName } from '#lib/team.js';
import type { CrewPhase } from '#lib/service-day.js';

export const CREW_SERVICES = ['traditional', 'contemporary'] as const;
export type CrewService = (typeof CREW_SERVICES)[number];

export const SERVICE_OF: Record<CrewService, ServiceName> = {
	traditional: 'Traditional',
	contemporary: 'Contemporary'
};

export const crewRoomId = (date: string, service: ServiceName) =>
	`sunday:${date.slice(0, 10)}:${service.toLowerCase()}`;

/** `sunday:2026-12-06:traditional` into its date and service, or null. */
export function parseCrewRoom(id: string): { date: string; service: ServiceName } | null {
	const m = /^sunday:(\d{4}-\d{2}-\d{2}):(traditional|contemporary|svc[0-9a-f]{6})$/.exec(id);
	// An added service's room is named by its key, which is also its id.
	return m ? { date: m[1], service: SERVICE_OF[m[2] as CrewService] ?? m[2] } : null;
}

/** The seats that belong to one service (only these can be open): the old six, then extras. */
export function serviceJobs(service: ServiceName, slots: Partial<Slots> = {}): SlotKey[] {
	return serviceSlots(slots).filter((k) => JOBS[k].service === service);
}

/** A service's seats, then the date's (Photo, Video and any other seat for both services). */
export function crewSlots(slots: Slots, service: ServiceName): SlotKey[] {
	return allSlots(slots).filter(
		(k) => !isTeamSeat(k) && (JOBS[k].service === service || JOBS[k].service === 'Both services')
	);
}

/** Someone actually holds this slot (not empty, not "not needed"). */
const held = (v: string | undefined): v is string => !!v && v.trim() !== '' && v !== NOT_NEEDED;

/**
 * The crew of one service: the people in its own slots, plus Photo and Video (they cover both
 * services). Photo and Video may be missing from an older snapshot: read as nobody.
 */
export function crewOf(slots: Slots, service: ServiceName): string[] {
	const out = new Set<string>();
	for (const k of crewSlots(slots, service)) {
		const v = slots[k];
		if (held(v)) out.add(v.trim());
	}
	return [...out];
}

/** One calm system line in a crew room. Names nobody: not who dropped out, not who took it. */
export interface CoverLine {
	slot: SlotKey;
	state: 'open' | 'covered';
	/** "Camera", "Sound", "ProPresenter", "Stream". */
	job: string;
	tone: JobTone;
	words: string;
}

const jobWord = (k: SlotKey) => jobName(JOBS[k].role);
const lowerJob = (k: SlotKey) =>
	jobWord(k) === 'ProPresenter' ? 'ProPresenter' : jobWord(k).toLowerCase();

/** "on Sunday", or the weekday for a service on another day. */
export function onDay(date: string): string {
	const d = new Date(`${date.slice(0, 10)}T12:00:00Z`);
	return `on ${d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })}`;
}

/**
 * The cover lines for one service: an open line for each of its jobs that is empty, and a
 * covered line for a job someone handed back (`handedBack`) that is held again. In Sheet order.
 */
export function coverLines(
	slots: Slots,
	service: ServiceName,
	date: string,
	handedBack: ReadonlySet<string>
): CoverLine[] {
	const out: CoverLine[] = [];
	for (const k of serviceJobs(service, slots)) {
		const v = slots[k];
		const base = { slot: k, job: jobWord(k), tone: JOBS[k].tone };
		if (v === '') {
			const job = lowerJob(k);
			const a = /^[aeiou]/i.test(job) ? 'An' : 'A';
			out.push({ ...base, state: 'open', words: `${a} ${job} spot is open ${onDay(date)}` });
		} else if (held(v) && handedBack.has(k)) {
			out.push({ ...base, state: 'covered', words: `${jobWord(k)} is covered` });
		}
	}
	return out;
}

/** The ticket at the top of a crew room: service, date, time and room, and where it stands. */
export interface CrewTicket {
	service: ServiceName;
	date: string;
	/** "Sun, Dec 6". */
	dateWords: string;
	/** "9:30", or null when Setup has no time for it. */
	time: string | null;
	room: string;
	phase: CrewPhase;
}

export function crewTicket(
	service: ServiceName,
	date: string,
	time: string | null,
	phase: CrewPhase
): CrewTicket {
	return { service, date, dateWords: dayDate(date), time, room: roomOf(service), phase };
}

/**
 * The Sunday status line under the ticket (build E): one calm sentence for where the Sunday is,
 * from the room's phase (`crewRoomPhase`) and the service's own state (`serviceState`), both from
 * service-day.ts: nothing here compares a time. Never red, never a countdown, no names.
 */
export function sundayStatus(
	phase: CrewPhase,
	state: 'upcoming' | 'on' | 'over',
	service: ServiceName
): string {
	if (phase === 'archived') return 'This Sunday is done and the room is archived.';
	if (phase === 'early')
		return `Setting up for ${serviceName(service)}: the room opens a few days before.`;
	if (phase === 'over' || state === 'over')
		return `The ${serviceName(service)} service is over. Pack down, then this room goes read only.`;
	if (state === 'on') return `The ${serviceName(service)} service is on.`;
	return `Getting ready for ${serviceName(service)}: check your station and tell the room what you need.`;
}

/** The room's name in the rail and its header: "Traditional, Dec 6". */
export const crewTitle = (service: ServiceName, date: string) =>
	`${serviceName(service)}, ${shortDate(date)}`;

/** What the ticket's lamp says, a word for every phase. Never red: none of these is a fault. */
export const PHASE_WORDS: Record<Exclude<CrewPhase, 'early'>, string> = {
	open: 'Crew room open',
	over: 'Read only after pack-down',
	archived: 'Archived'
};
