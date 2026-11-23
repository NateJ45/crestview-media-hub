// Labels and keys the coordinator pages and their server code share.
import { NOT_NEEDED, type SlotKey } from '#lib/rota-types.js';

/** What each Schedule column is, for labels and the job colour beside it. */
export const SLOT_INFO: Record<
	SlotKey,
	{ job: string; service: 'Traditional' | 'Contemporary'; short: string; tone: string }
> = {
	tradStream: { job: 'Stream', service: 'Traditional', short: 'Trad', tone: 'stream' },
	tradSound: { job: 'Sound', service: 'Traditional', short: 'Trad', tone: 'sound' },
	tradPro: { job: 'ProPresenter', service: 'Traditional', short: 'Trad', tone: 'pp' },
	tradCamera: { job: 'Camera', service: 'Traditional', short: 'Trad', tone: 'cam' },
	contSound: { job: 'Sound', service: 'Contemporary', short: 'Contemp', tone: 'sound' },
	contPro: { job: 'ProPresenter', service: 'Contemporary', short: 'Contemp', tone: 'pp' }
};

export const TRAINING_JOBS = ['camera', 'sound', 'pro', 'stream', 'photo', 'video'] as const;
export type TrainingJob = (typeof TRAINING_JOBS)[number];

/**
 * The jobs the Sheet's Training tab has a column for. Photo and Video are hub-only
 * until the Sheet learns them: never send them in setTraining or trainingUpdate.
 */
export const SHEET_TRAINING_JOBS = ['camera', 'sound', 'pro', 'stream'] as const;
export type SheetTrainingJob = (typeof SHEET_TRAINING_JOBS)[number];
export function isSheetTrainingJob(job: unknown): job is SheetTrainingJob {
	return (SHEET_TRAINING_JOBS as readonly unknown[]).includes(job);
}

export const TRAINING_INFO: Record<TrainingJob, { job: string; tone: string }> = {
	camera: { job: 'Camera', tone: 'cam' },
	sound: { job: 'Sound', tone: 'sound' },
	pro: { job: 'ProPresenter', tone: 'pp' },
	stream: { job: 'Stream', tone: 'stream' },
	photo: { job: 'Photo', tone: 'photo' },
	video: { job: 'Video', tone: 'video' }
};

/** Cell keys shared by the page and the server, so a refusal lands on the right cell. */
export const cellKey = {
	slot: (id: string, slot: string) => `slot:${id}:${slot}`,
	note: (id: string) => `note:${id}`,
	standby: (id: string) => `standby:${id}`,
	learning: (id: string) => `learning:${id}`,
	away: (id: string, person: string) => `away:${id}:${person}`,
	training: (name: string, job: string) => `training:${name}:${job}`
};

/** How a Schedule value reads to people: '' is still needed, '—' is not needed. */
export function shown(v: string): string {
	if (v === '') return 'Needed';
	if (v === NOT_NEEDED) return 'Not needed';
	return v;
}
