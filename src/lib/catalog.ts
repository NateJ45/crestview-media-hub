// The catalogue of places and services (docs/FLEXIBLE-SERVICES-PLAN.md step 1): what the church's
// rooms are called, and each service's name, usual place and livestream. Leaders change it in
// Rota setup; code means a service by its permanent key (`trad`, `cont`), which the code writes
// as `Traditional` and `Contemporary`, never by the name. Pure, no bindings.
//
// One copy is current at a time: the server sets it for each request (hooks.server.ts) and the
// root layout sets it in the browser. It is the same for everyone (church settings, no person's
// own rows), so a module variable is safe.
import type { ServiceSlotKey } from './rota-types.js';
import type { ServiceName } from './team.js';

export type ServiceKey = 'trad' | 'cont';

export const SERVICE_KEYS: Record<ServiceName, ServiceKey> = {
	Traditional: 'trad',
	Contemporary: 'cont'
};

export interface Place {
	id: string;
	name: string;
	retired: boolean;
	version: number;
}

export interface ServiceType {
	key: ServiceKey;
	name: string;
	/** The usual place; '' when none is set. */
	placeId: string;
	streamed: boolean;
	version: number;
}

/** The colour a job wears: the job tokens in app.css. A new job picks from its team's set. */
export type JobHue = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

export const TEAM_HUES: Record<string, readonly JobHue[]> = {
	av: ['sound', 'pp', 'stream', 'cam'],
	creative: ['photo', 'video']
};

export const JOB_ICON_CHOICES = [
	'mic',
	'slides',
	'live',
	'camera',
	'image',
	'video',
	'sliders',
	'music'
] as const;
export type JobIconName = (typeof JOB_ICON_CHOICES)[number];

export interface Job {
	/** Permanent: stored rows and code mean a job by this. */
	key: string;
	team: string;
	name: string;
	hue: JobHue;
	icon: JobIconName;
	/** Minutes before the service starts; a checklist's own minutes still win. */
	arriveMinutes: number;
	/** One person for the whole day, not one per service. */
	dayWide: boolean;
	retired: boolean;
	version: number;
}

/** The six jobs the Sunday rota has columns for. Any other job is not on it yet (steps 3 to 5). */
export const ROTA_JOB_KEYS = ['sound', 'pro', 'stream', 'camera', 'photo', 'video'] as const;
export type RotaJobKey = (typeof ROTA_JOB_KEYS)[number];
export const onSundayRota = (key: string): boolean =>
	(ROTA_JOB_KEYS as readonly string[]).includes(key);

const job = (
	key: RotaJobKey,
	team: string,
	name: string,
	hue: JobHue,
	icon: JobIconName,
	arriveMinutes: number,
	dayWide = false
): Job => ({ key, team, name, hue, icon, arriveMinutes, dayWide, retired: false, version: 1 });

export const DEFAULT_JOBS: readonly Job[] = [
	job('sound', 'av', 'Sound', 'sound', 'mic', 60),
	job('pro', 'av', 'ProPresenter', 'pp', 'slides', 45),
	job('stream', 'av', 'Stream', 'stream', 'live', 45),
	job('camera', 'av', 'Camera', 'cam', 'camera', 30),
	job('photo', 'creative', 'Photo', 'photo', 'image', 30, true),
	job('video', 'creative', 'Video', 'video', 'video', 30, true)
];

/** How many people a service type needs on one job. No row, or 0: not on this type. */
export interface TypeJob {
	type: ServiceKey;
	job: string;
	need: number;
}

export const TYPE_JOB_MAX = 9;

/** What migration 0221 seeds. Whole-day jobs belong to the Sunday, not to a type. */
export const DEFAULT_TYPE_JOBS: readonly TypeJob[] = [
	...['stream', 'sound', 'pro', 'camera'].map((job): TypeJob => ({ type: 'trad', job, need: 1 })),
	...['sound', 'pro'].map((job): TypeJob => ({ type: 'cont', job, need: 1 }))
];

/** The Sunday rota's columns (one person each). Other pairs cannot be rostered yet. */
const TYPE_SLOTS: Record<ServiceKey, Record<string, ServiceSlotKey>> = {
	trad: { stream: 'tradStream', sound: 'tradSound', pro: 'tradPro', camera: 'tradCamera' },
	cont: { sound: 'contSound', pro: 'contPro' }
};

export const slotFor = (type: ServiceKey, job: string): ServiceSlotKey | null =>
	Object.hasOwn(TYPE_SLOTS[type], job) ? TYPE_SLOTS[type][job] : null;

export const needOf = (list: readonly TypeJob[], type: ServiceKey, job: string): number =>
	list.find((x) => x.type === type && x.job === job)?.need ?? 0;

/** The rota columns a new date of this type opens; no type: every type's. */
export function openSlots(list: readonly TypeJob[], type?: ServiceKey): Set<ServiceSlotKey> {
	const wanted = list.filter((x) => x.need >= 1 && (!type || x.type === type));
	return new Set(wanted.flatMap((x) => slotFor(x.type, x.job) ?? []));
}

export interface Catalog {
	/** In the leaders' order, retired ones included (old rows still name them). */
	places: Place[];
	types: ServiceType[];
	/** Every team's jobs in their leaders' order, retired ones included. */
	jobs: Job[];
	/** What each service type needs. */
	typeJobs: TypeJob[];
}

/** The code default: what migration 0219 seeds, and what a failed read falls back to. */
export const DEFAULT_CATALOG: Catalog = {
	places: [
		{ id: 'main', name: 'Main Sanctuary', retired: false, version: 1 },
		{ id: 'middle', name: 'Middle Sanctuary', retired: false, version: 1 }
	],
	types: [
		{ key: 'trad', name: 'Traditional', placeId: 'main', streamed: true, version: 1 },
		{ key: 'cont', name: 'Contemporary', placeId: 'middle', streamed: false, version: 1 }
	],
	jobs: [...DEFAULT_JOBS],
	typeJobs: [...DEFAULT_TYPE_JOBS]
};

let current: Catalog = DEFAULT_CATALOG;

export function setCatalog(next: Catalog | null | undefined): void {
	current = next?.types?.length ? next : DEFAULT_CATALOG;
}

export const catalog = (): Catalog => current;

export function serviceType(service: ServiceName): ServiceType {
	const key = SERVICE_KEYS[service];
	return (
		current.types.find((t) => t.key === key) ?? DEFAULT_CATALOG.types.find((t) => t.key === key)!
	);
}

/** The words people see for a service: its name in Rota setup. Anything else comes back as is. */
export function serviceName(service: string): string {
	return Object.hasOwn(SERVICE_KEYS, service) ? serviceType(service as ServiceName).name : service;
}

/** The service a piece of typed or imported words means, by its current name or its old one. */
export function serviceNamed(words: string): ServiceName | null {
	const w = words.toLowerCase();
	const all = Object.keys(SERVICE_KEYS) as ServiceName[];
	return (
		all.find((s) => w.includes(serviceName(s).toLowerCase())) ??
		all.find((s) => w.includes(s.toLowerCase())) ??
		null
	);
}

export function placeName(id: string | null | undefined): string {
	return (id && current.places.find((p) => p.id === id)?.name) || '';
}

/** The usual room of a service ('' when none is set). */
export const roomOf = (service: ServiceName): string => placeName(serviceType(service).placeId);

/** The row a room is asked about: a special service may meet somewhere of its own. */
export interface PlacedRow {
	special?: boolean;
	placeId?: string | null;
	placeOther?: string | null;
}

/** Where a service meets on one row: the special's own place first, else the usual room. */
export function roomFor(service: ServiceName, row?: PlacedRow | null): string {
	const own = row?.special ? row.placeOther || placeName(row.placeId) : '';
	return own || roomOf(service);
}

/** The room of a job: one service's, or both services' rooms for a whole-Sunday job. */
export function jobRoom(service: ServiceName | 'Both services', row?: PlacedRow | null): string {
	if (service !== 'Both services') return roomFor(service, row);
	const all = (Object.keys(SERVICE_KEYS) as ServiceName[]).map((s) => roomFor(s, row));
	return [...new Set(all.filter(Boolean))].join(' and ');
}

/** The rooms a person may pick today: every place not retired, in the leaders' order. */
export const activePlaces = (): Place[] => current.places.filter((p) => !p.retired);

export const placeNames = (): string[] => activePlaces().map((p) => p.name);

/**
 * Every way code and stored rows write one of the six rota jobs, and its key: the training
 * column, the colour stem, and the word the Sheet and the checklists use.
 */
const JOB_ALIASES: Record<string, RotaJobKey> = {
	sound: 'sound',
	Sound: 'sound',
	pro: 'pro',
	pp: 'pro',
	ProPresenter: 'pro',
	stream: 'stream',
	Stream: 'stream',
	camera: 'camera',
	cam: 'camera',
	Camera: 'camera',
	photo: 'photo',
	Photo: 'photo',
	video: 'video',
	Video: 'video'
};

export const jobKeyOf = (id: string): string =>
	Object.hasOwn(JOB_ALIASES, id) ? JOB_ALIASES[id] : id;

export function jobRecord(id: string): Job | undefined {
	const key = jobKeyOf(id);
	return current.jobs?.find((j) => j.key === key) ?? DEFAULT_JOBS.find((j) => j.key === key);
}

/**
 * The words people see for a job, given its key, its colour stem (`pp`, `cam`) or its stored
 * word (`ProPresenter`). Anything else (a typed role, "Standby") comes back as is.
 */
export const jobName = (id: string): string => jobRecord(id)?.name ?? id;

/** How many minutes before the start a job arrives; `fallback` for anything that is not a job. */
export const jobArrive = (id: string, fallback = 45): number =>
	jobRecord(id)?.arriveMinutes ?? fallback;

/** The job a piece of typed or imported words means, by its current name or its stored word. */
export function jobNamed(words: string): string | null {
	const w = words.trim().toLowerCase();
	const byName = (current.jobs ?? DEFAULT_JOBS).find((j) => j.name.toLowerCase() === w);
	if (byName) return byName.key;
	const alias = Object.keys(JOB_ALIASES).find((a) => a.toLowerCase() === w);
	return alias ? JOB_ALIASES[alias] : null;
}

/** A team's jobs in its leaders' order; retired ones only when asked for. */
export const jobsOfTeam = (team: string, retired = false): Job[] =>
	(current.jobs ?? DEFAULT_JOBS).filter((j) => j.team === team && (retired || !j.retired));
