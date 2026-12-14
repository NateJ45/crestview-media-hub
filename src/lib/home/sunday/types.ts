// Sunday mode (docs/TEAMS-PLAN.md "Sunday mode"): the shapes. Plain data, first names and counts
// only, built by src/lib/server/home-sunday.ts and turned into blocks by `./blocks.ts`. Nothing
// here compares a time: the phase comes from `homePhase` (src/lib/service-day.ts).
import type { LampState } from '#lib/service-status.js';
import type { JobTone } from '#lib/team.js';
import type { ShootDayData } from '../shoot-day.js';

/** One of the viewer's own jobs on the service day. */
export interface SundayJob {
	role: string;
	tone: JobTone;
	service: string;
	/** "9:30" as the Sheet has it, or null on a special service. */
	time: string | null;
	/** When to arrive ("8:45"), or null with no time. */
	arrive: string | null;
	room: string;
}

/** One service of the day, with who is on (first names, never an empty slot). */
export interface SundayService {
	name: string;
	time: string | null;
	room: string;
	people: { name: string; role: string; tone: JobTone; you?: boolean }[];
	/** Slots still needing someone (counts only). */
	open: number;
	/** People on this service who said "I'll be there". */
	confirmed: number;
}

/** Everything Sunday mode reads, once per request. */
export interface SundayData {
	/** The service day the card is about: today, or tomorrow on the eve. */
	date: string;
	/** The viewer's own jobs that day, earliest first. Empty = off duty. */
	jobs: SundayJob[];
	services: SundayService[];
	/** The viewer said "I'll be there" for all of them (the eve card). */
	confirmed: boolean;
	/** Their checklist for the day, when they have a job with steps. */
	checklist: { steps: number; done: number } | null;
	/** This Sunday's order of worship has come in. */
	orderIn: boolean;
	/** The stream lamp for the day, from service-status.ts only. */
	stream: { state: LampState; label: string } | null;
	/** A service is being called from the hub (`currentRun`). */
	run: { service: string } | null;
	/** Coordinators, when "I'm here" is switched on: counts only (names stay in /admin). */
	arrivals: { here: number; expected: number } | null;
	/** Today's shoot from the shoot board (the viewer is on it, or a Creative job is on), else null. */
	shoot: { id: string; title: string; start: string; place: string } | null;
	/** Starting shots for a Photo or Video job when no shoot is booked. */
	shots: string[];
	/** The social desk's cards for the day (title and state word, never a maker). */
	desk: { id: string; title: string; state: string }[];
	/** Sermon-clip marks waiting for someone to make (a count). */
	clips: number;
	/** Thanks the viewer has not opened yet (a count). */
	thanks: number;
	/** The latest recap's date when it has a part of the viewer's own, else null. */
	recap: string | null;
	/** The viewer served today (their own services are over). */
	served: boolean;
}

/** Who is looking: decides which blocks the phase gets. */
export type SundayWho = 'duty' | 'team' | 'social' | 'coordinator' | 'stream-only';

export type SundayBlock =
	| {
			type: 'station';
			jobs: SundayJob[];
			compact: boolean;
			checklist: SundayData['checklist'];
			/** The order of service rides in the station card while arriving (null = not drawn). */
			orderIn: boolean | null;
	  }
	| { type: 'tomorrow'; jobs: SundayJob[]; confirmed: boolean; orderIn: boolean }
	| { type: 'follow'; run: SundayData['run'] }
	| { type: 'help' }
	| { type: 'who'; services: SundayService[] }
	/** Who the viewer is serving with: the others on their own services (first names). */
	| { type: 'with'; people: { name: string; role: string; tone: JobTone; service: string }[] }
	| { type: 'stream'; stream: SundayData['stream'] }
	| { type: 'order'; orderIn: boolean }
	/** Today's shoot. With `day` (the viewer holds a spot on one) it is the full shoot-day card. */
	| { type: 'shoot'; shoot: SundayData['shoot']; shots: string[]; day?: ShootDayData }
	| { type: 'desk'; posts: SundayData['desk']; clips: number }
	| {
			type: 'coordinator';
			gaps: number;
			confirmed: { yes: number; of: number };
			arrivals: SundayData['arrivals'];
			run: SundayData['run'];
	  }
	| { type: 'after'; served: boolean; thanks: number; recap: string | null };

export interface SundayView {
	kind: 'sunday';
	phase: 'eve' | 'arrive' | 'during' | 'after';
	who: SundayWho;
	/** The viewer has a job that day (their home folds away modules 3, 4, 5 and 8). */
	duty: boolean;
	blocks: SundayBlock[];
}
