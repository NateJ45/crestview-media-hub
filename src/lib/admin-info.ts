// Labels and keys the coordinator pages and their server code share.
import { jobName, serviceIds, serviceName } from './catalog.js';
import { NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';
import { parseSlot } from '#lib/slots.js';
import { jobInfo } from '#lib/team.js';

const training = (word: string, tone: string) => ({
	word,
	tone,
	get job() {
		return jobName(word);
	}
});
export interface SlotInfo {
	/** The job's name today (the catalogue), with the seat number past the first: for people. */
	job: string;
	/** The stored word: what is saved and compared. */
	word: string;
	/** Photo and Video are whole-Sunday jobs: one person for both services. */
	service: string;
	short: string;
	tone: string;
}

const SHORT: Record<string, string> = {
	Traditional: 'Trad',
	Contemporary: 'Contemp',
	'Both services': 'Both'
};

function slotInfo(key: string): SlotInfo | undefined {
	const info = jobInfo(key);
	const seat = parseSlot(key)?.seat ?? 1;
	if (!info) return undefined;
	return {
		get job() {
			return seat > 1 ? `${jobName(info.role)} ${seat}` : jobName(info.role);
		},
		word: info.role,
		service: info.service,
		// An added service: its name's first word, short enough for a column head.
		get short() {
			return SHORT[info.service] ?? serviceName(info.service).split(' ')[0].slice(0, 8);
		},
		tone: info.tone
	};
}

/** What each seat is, for labels and the job colour beside it (any key, src/lib/slots.ts). */
export const SLOT_INFO: Record<SlotKey, SlotInfo> = new Proxy({} as Record<string, SlotInfo>, {
	get: (_, key) => (typeof key === 'string' ? slotInfo(key) : undefined),
	has: (_, key) => typeof key === 'string' && !!parseSlot(key)
}) as Record<SlotKey, SlotInfo>;

/** `Both services` reads in a sentence as "both services" ("all services" once there are more
 *  than two): the service words for a job line. */
export function serviceWords(service: string): string {
	if (service !== 'Both services') return serviceName(service);
	return serviceIds().length > 2 ? 'all services' : 'both services';
}

export const TRAINING_JOBS = ['camera', 'sound', 'pro', 'stream', 'photo', 'video'] as const;
export type TrainingJob = (typeof TRAINING_JOBS)[number];

/**
 * The jobs the Sheet's Training tab always has a column for. Photo and Video are on the Sheet
 * only once the snapshot says so (`trainingJobs`, contract 1.7): until then they are hub-only,
 * and setTraining and trainingUpdate must never carry them. Use `sheetTrainingJobs(extra)` /
 * `isSheetTrainingJob(job, extra)` with the synced list (`meta.trainingJobs`) to include them.
 */
export const SHEET_TRAINING_JOBS = ['camera', 'sound', 'pro', 'stream'] as const;
export type SheetTrainingJob = (typeof SHEET_TRAINING_JOBS)[number];
export function isSheetTrainingJob(
	job: unknown,
	extra?: readonly string[] | null
): job is TrainingJob {
	if ((SHEET_TRAINING_JOBS as readonly unknown[]).includes(job)) return true;
	return (job === 'photo' || job === 'video') && !!extra && extra.includes(job);
}

/** The Training jobs the Sheet tracks: the four, plus Photo and Video when the snapshot lists them. */
export function sheetTrainingJobs(extra?: readonly string[] | null): TrainingJob[] {
	const more = (['photo', 'video'] as const).filter((j) => !!extra && extra.includes(j));
	return [...SHEET_TRAINING_JOBS, ...more];
}

export const TRAINING_INFO: Record<TrainingJob, { job: string; word: string; tone: string }> = {
	camera: training('Camera', 'cam'),
	sound: training('Sound', 'sound'),
	pro: training('ProPresenter', 'pp'),
	stream: training('Stream', 'stream'),
	photo: training('Photo', 'photo'),
	video: training('Video', 'video')
};

/** Cell keys shared by the page and the server, so a refusal lands on the right cell. */
export const cellKey = {
	slot: (id: string, slot: string) => `slot:${id}:${slot}`,
	note: (id: string) => `note:${id}`,
	standby: (id: string) => `standby:${id}`,
	learning: (id: string) => `learning:${id}`,
	away: (id: string, person: string) => `away:${id}:${person}`,
	training: (name: string, job: string) => `training:${name}:${job}`,
	seat: (id: string, seat: string) => `seat:${id}:${seat}`,
	/** A Draft Rota cell (contract 1.9): a service job, standby or learning. */
	draft: (id: string, cell: string) => `draft:${id}:${cell}`
};

/** How a Schedule value reads to people: '' is still needed, '—' is not needed. */
export function shown(v: string): string {
	if (v === '') return 'Needed';
	if (v === NOT_NEEDED) return 'Not needed';
	return v;
}
