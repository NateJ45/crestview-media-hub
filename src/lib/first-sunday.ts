// The newcomer's path, the parts the pages and the server share: the First Sunday pack (its
// teams, parts and the wording it starts with) and the words for a planned first Sunday.
// Pure, no bindings. The starting wording is generic on purpose (this repo is public):
// coordinators make it true on /admin/first-sunday.
import { TRAINING_JOBS, type TrainingJob } from './admin-info.js';

export const PACK_TEAMS = ['av', 'creative'] as const;
export type PackTeam = (typeof PACK_TEAMS)[number];
export const TEAM_WORDS: Record<PackTeam, string> = { av: 'AV team', creative: 'Creative team' };
export const isPackTeam = (v: unknown): v is PackTeam =>
	(PACK_TEAMS as readonly unknown[]).includes(v);

export const PACK_PARTS = [
	{ id: 'parking', label: 'Where to park and which door', icon: 'home' },
	{ id: 'booth', label: 'Where to find the booth', icon: 'search' },
	{ id: 'arrive', label: 'When to arrive', icon: 'clock' },
	{ id: 'wear', label: 'What to wear', icon: 'user' },
	{ id: 'happens', label: 'What will happen', icon: 'list' },
	{ id: 'meet', label: 'Who will meet you', icon: 'team' }
] as const;
export type PackPart = (typeof PACK_PARTS)[number]['id'];
export const PART_MAX = 600;

export type PackParts = Record<PackPart, string>;

const SHARED = {
	parking:
		'Park in the church car park and come in by the main doors. If you are not sure which door, ask your leader before the day.',
	wear: 'Come as you are: comfortable, tidy clothes and quiet shoes. You do not need to buy anything.'
};

export const DEFAULT_PACKS: Record<PackTeam, { title: string; parts: PackParts }> = {
	av: {
		title: 'Your first Sunday with the AV team',
		parts: {
			parking: SHARED.parking,
			booth:
				'The booth is the desk with the screens and the sound board in the room where the service happens. Anyone at the doors can point you to it.',
			arrive:
				'Come about 15 minutes before your buddy starts setting up. They will tell you the time.',
			wear: SHARED.wear,
			happens:
				'You are there to watch. Sit beside your buddy, see how a service runs and ask anything you like between the parts. Nobody expects you to press a button, and there is no test.',
			meet: 'Your buddy meets you at the booth. If you have not heard who that is, ask a leader.'
		}
	},
	creative: {
		title: 'Your first Sunday with the Creative team',
		parts: {
			parking: SHARED.parking,
			booth:
				'The Creative team does not sit in one place. Start at the AV booth: your buddy will meet you there and walk the room with you.',
			arrive:
				'Come about 15 minutes before the service you are shadowing, so there is time to say hello and look around.',
			wear: 'Dark, quiet clothes and soft shoes help you move around without being noticed. You do not need your own camera to start.',
			happens:
				'You are there to watch. Follow your buddy, see where they stand and when they hold back, and ask questions between the parts. There is no pressure to take a single picture.',
			meet: 'Your buddy meets you by the AV booth. If you have not heard who that is, ask a leader.'
		}
	}
};

/** Meta as stored on a document: each part's text; a missing or empty one falls back. */
export function partsOf(meta: unknown, team: PackTeam): PackParts {
	const stored = (meta as { parts?: Record<string, unknown> } | null | undefined)?.parts ?? {};
	return Object.fromEntries(
		PACK_PARTS.map(({ id }) => {
			const v = stored[id];
			const words = typeof v === 'string' && v.trim() ? v.trim().slice(0, PART_MAX) : '';
			return [id, words || DEFAULT_PACKS[team].parts[id]];
		})
	) as PackParts;
}

const CREATIVE_JOBS: readonly TrainingJob[] = ['photo', 'video'];
export const teamOfJob = (job: TrainingJob): PackTeam =>
	CREATIVE_JOBS.includes(job) ? 'creative' : 'av';

/** The packs that matter to someone curious about these jobs, the first job's team first. */
export function teamsFor(jobs: readonly TrainingJob[]): PackTeam[] {
	const teams = [...new Set(jobs.map(teamOfJob))];
	return teams.length ? teams : ['av'];
}

export const isJob = (v: unknown): v is TrainingJob =>
	(TRAINING_JOBS as readonly unknown[]).includes(v);

/** The enquiry form's job keys as learning-path jobs; 'any' (not sure) is no job. */
export function jobFromEnquiry(job: string): TrainingJob | null {
	const map: Record<string, TrainingJob> = {
		sound: 'sound',
		pp: 'pro',
		stream: 'stream',
		cam: 'camera',
		photo: 'photo',
		video: 'video'
	};
	return map[job] ?? null;
}

/** "How was it?" 1 to 5, in words (the number never stands alone). */
export const FEEL_WORDS = ['Hard going', 'A bit much', 'All right', 'Good', 'Loved it'] as const;
export const feelWords = (n: number) => FEEL_WORDS[n - 1] ?? '';
export const HOW_NOTE_MAX = 500;
/** "How was it?" is asked for this many days after the day, then left alone. */
export const HOW_ASK_DAYS = 28;
/** The coordinators' "New people" view covers this many days. */
export const NEW_DAYS = 56;

/**
 * Where a person's First Sunday block is: the Care tab of their page. The block renders only on
 * that tab, so a bare `#first-sunday` opened Overview and found nothing (flow audit, AV leader 1).
 */
export const firstSundayHref = (rota: string) =>
	`/admin/people/${encodeURIComponent(rota)}?tab=care#first-sunday`;
