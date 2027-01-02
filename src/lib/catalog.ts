// The catalogue of places and services (docs/FLEXIBLE-SERVICES-PLAN.md step 1): what the church's
// rooms are called, and each service's name, usual place and livestream. Leaders change it in
// Rota setup; code means a service by its permanent key, never by the name. Stored rows write a
// service as its id (`ServiceName`): the two first ones as `Traditional` and `Contemporary`, a
// service added in the hub as its own key (`svc1a2b3c`). Pure, no bindings.
//
// One copy is current at a time: the server sets it for each request (hooks.server.ts) and the
// root layout sets it in the browser. It is the same for everyone (church settings, no person's
// own rows), so a module variable is safe.
import { ruleHas, type RepeatRule } from './repeat-rule.js';
import type { ServiceSlotKey } from './rota-types.js';
import { inTimeOrder, type FirstTimes } from './service-sort.js';
import type { ServiceName } from './team.js';

export type ServiceKey = string;

/** The two services that have always been here: their stored word and their key. */
export const SERVICE_KEYS: Record<'Traditional' | 'Contemporary', 'trad' | 'cont'> = {
	Traditional: 'trad',
	Contemporary: 'cont'
};

/** The key of a service added in the hub. */
export const ADDED_SERVICE_KEY = /^svc[0-9a-f]{6}$/;

export const serviceKeyOf = (id: string): ServiceKey =>
	Object.hasOwn(SERVICE_KEYS, id) ? SERVICE_KEYS[id as keyof typeof SERVICE_KEYS] : id;

export const serviceIdOf = (key: ServiceKey): ServiceName =>
	key === 'trad' ? 'Traditional' : key === 'cont' ? 'Contemporary' : key;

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
	/** An added service's start time (`hubTime`); '' for the first two, whose times are in Setup. */
	time: string;
	/** Which Sundays an added service is on (`repeat-rule.ts`); the first two are weekly. */
	repeat?: RepeatRule;
	/** The first Sunday that rule counts from; '' for every Sunday it has been on. */
	repeatFrom?: string;
	retired: boolean;
	version: number;
}

/** The colour a job wears: the job tokens in app.css. A new job picks from its team's set. */
export type JobHue = 'sound' | 'pp' | 'stream' | 'cam' | 'photo' | 'video';

export const TEAM_HUES: Record<string, readonly JobHue[]> = {
	av: ['sound', 'pp', 'stream', 'cam'],
	creative: ['photo', 'video']
};

/** The colours a team's jobs are picked from: its own palette, or any of them for a team added in the hub. */
export const jobHues = (team: string): readonly JobHue[] =>
	TEAM_HUES[team] ?? Object.values(TEAM_HUES).flat();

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
export const JOB_ICON_WORDS: Readonly<Record<JobIconName, string>> = {
	mic: 'Microphone',
	slides: 'Slides',
	live: 'Broadcast',
	camera: 'Camera',
	image: 'Picture',
	video: 'Video',
	sliders: 'Sliders',
	music: 'Music'
};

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
	/** The church day it was retired (`YYYY-MM-DD`); '' when in use. Dates up to that day keep it. */
	retiredOn?: string;
	version: number;
}

/**
 * The six jobs the hub started with (the eight old seat keys mean them). Leaders rename, recolour,
 * retire and bring them back like any other job; only the whole-day rule stays as it is.
 */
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
): Job => ({
	key,
	team,
	name,
	hue,
	icon,
	arriveMinutes,
	dayWide,
	retired: false,
	retiredOn: '',
	version: 1
});

export const DEFAULT_JOBS: readonly Job[] = [
	job('sound', 'av', 'Sound', 'sound', 'mic', 60),
	job('pro', 'av', 'ProPresenter', 'pp', 'slides', 45),
	job('stream', 'av', 'Stream', 'stream', 'live', 45),
	job('camera', 'av', 'Camera', 'cam', 'video', 30),
	job('photo', 'creative', 'Photo', 'photo', 'camera', 30, true),
	job('video', 'creative', 'Video', 'video', 'video', 30, true)
];

/**
 * A Worship team job: a seat in the band (step 9). Its key is the band position's id, so seats,
 * skills and history point at it. It has no colour, arrival time or place on the Sunday rota.
 */
export interface BandJob {
	key: string;
	name: string;
	/** What the band needs to know about it: `lead`, `voice` or `instrument`. */
	part: string;
	sort: number;
	retired: boolean;
	version: number;
}

/**
 * Each first job's colour stem: its tone in screens (`--cam`, `job-cam`, `static/email/job-cam.png`).
 * The stem stays the job's identity; a leader's colour choice points the stem's tokens at another
 * palette colour (`jobColourCss`) and its icon comes from the job record (`stemIcon`).
 */
export const FIRST_JOB_STEM: Readonly<Record<string, JobHue>> = {
	sound: 'sound',
	pro: 'pp',
	stream: 'stream',
	camera: 'cam',
	photo: 'photo',
	video: 'video'
};

/** The palette colours by name, for the colour picker (never red or green: those are status). */
export const HUE_WORDS: Readonly<Record<JobHue, string>> = {
	sound: 'Teal',
	pp: 'Blue',
	stream: 'Plum',
	cam: 'Violet',
	photo: 'Ochre',
	video: 'Coral'
};

const stemOwner = (stem: string) =>
	Object.keys(FIRST_JOB_STEM).find((k) => FIRST_JOB_STEM[k] === stem);

/** The icon a stem wears now: its first job's icon (a leader may change it), else none. */
export function stemIcon(stem: string): JobIconName | undefined {
	const key = stemOwner(stem);
	return key ? jobRecord(key)?.icon : undefined;
}

/** The palette colour a stem shows now: its first job's colour, else the stem itself. */
export function stemHue(stem: string): string {
	const key = stemOwner(stem);
	return (key && jobRecord(key)?.hue) || stem;
}

const STEM_PARTS = ['', 'bg', 'solid'] as const;

/**
 * The CSS that shows each first job in the colour a leader picked: `body > *` points the job's stem
 * tokens at the picked colour's `--base-*` copy (app.css, so a swap never loops). '' when every
 * first job wears its own colour. A job added with that stem follows it.
 */
export function jobColourCss(jobs: readonly Job[] | undefined): string {
	const moved = (jobs ?? []).filter((j) => {
		const stem = FIRST_JOB_STEM[j.key];
		return stem && j.hue !== stem && Object.hasOwn(HUE_WORDS, j.hue);
	});
	if (!moved.length) return '';
	const lines = moved.flatMap((j) =>
		STEM_PARTS.map((p) => `--${FIRST_JOB_STEM[j.key]}${p}:var(--base-${j.hue}${p})`)
	);
	return `body>*{${lines.join(';')}}`;
}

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

/** The first two services' old seat keys (one person each). Other pairs are `key:job:seat`. */
const TYPE_SLOTS: Record<'trad' | 'cont', Record<string, ServiceSlotKey>> = {
	trad: { stream: 'tradStream', sound: 'tradSound', pro: 'tradPro', camera: 'tradCamera' },
	cont: { sound: 'contSound', pro: 'contPro' }
};

export const slotFor = (type: ServiceKey, job: string): ServiceSlotKey | null => {
	const old = type === 'trad' || type === 'cont' ? TYPE_SLOTS[type] : null;
	return old && Object.hasOwn(old, job) ? old[job] : null;
};

/** Whether a service's repeat rule puts it on a Sunday. */
export function runsOn(type: ServiceType | undefined, date: string): boolean {
	if (!type) return true;
	const rule = type.repeat ?? 'weekly';
	if (!type.repeatFrom) return true;
	return ruleHas(rule, type.repeatFrom, date);
}

export const needOf = (list: readonly TypeJob[], type: ServiceKey, job: string): number =>
	list.find((x) => x.type === type && x.job === job)?.need ?? 0;

/** A service type's time, place or job number from a date on ("this and every later date"). */
export interface TypeChange {
	type: ServiceKey;
	/** 'time', 'place' or 'job:<job key>'. */
	field: string;
	/** '' for the number a job had before its first change. */
	from: string;
	value: string;
}

/**
 * What one date has of its own: a service's time or place ("this date only"), its title, or `off`,
 * a service deleted from that date alone (service-acts.ts). A special service's title is kept under
 * its row's id instead of a service type's key.
 */
export interface DateChange {
	date: string;
	type: ServiceKey;
	field: 'time' | 'place' | 'off' | 'title';
	value: string;
}

export interface Catalog {
	/** In the leaders' order, retired ones included (old rows still name them). */
	places: Place[];
	types: ServiceType[];
	/** The AV and Creative jobs in their leaders' order, retired ones included. */
	jobs: Job[];
	/**
	 * The Worship team's jobs (the band's seats), kept apart so nothing that fills the Sunday rota
	 * from `jobs` can ever open a seat for one.
	 */
	bandJobs?: BandJob[];
	/** What each service type needs of the band (`special`: special services). */
	bandTypeJobs?: (TypeJob & { optional: boolean })[];
	/** A date's own band numbers. */
	bandDated?: { date: string; type: string; job: string; need: number }[];
	/** What each service type needs, as it stands after every change. */
	typeJobs: TypeJob[];
	/** Changes that start on a date, and the dates with a time or place of their own. */
	changes?: TypeChange[];
	dated?: DateChange[];
	/** When the first two services start, around the swap date (Setup), so any list can put a
	 *  day's services in time order (service-sort.ts). Null before the first pull. */
	firstTimes?: FirstTimes | null;
}

/** What a field has been changed to by a date; null when no change covers it. */
export function usualOn(
	cat: Catalog,
	type: ServiceKey,
	field: string,
	date: string
): string | null {
	let best: TypeChange | null = null;
	for (const c of cat.changes ?? []) {
		if (c.type !== type || c.field !== field || c.from > date) continue;
		if (!best || c.from > best.from) best = c;
	}
	return best ? best.value : null;
}

/** A date's time or place where it is not the type's own: its own first, else the change's. */
export function valueOn(
	cat: Catalog,
	type: ServiceKey,
	field: 'time' | 'place',
	date: string
): string | null {
	const own = cat.dated?.find((x) => x.date === date && x.type === type && x.field === field);
	return own ? own.value : usualOn(cat, type, field, date);
}

/** How many people a service type usually needed on a job on a date. */
export function needOn(cat: Catalog, type: ServiceKey, job: string, date: string): number {
	const then = usualOn(cat, type, `job:${job}`, date);
	return then === null ? needOf(cat.typeJobs, type, job) : Number(then);
}

/** Every type's numbers as they stood on a date. */
export const typeJobsOn = (cat: Catalog, list: readonly TypeJob[], date: string): TypeJob[] =>
	list.map((x) => ({ ...x, need: needOn(cat, x.type, x.job, date) }));

/** Today on the church's clock. */
export const churchToday = (): string =>
	new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

/** The code default: what migration 0219 seeds, and what a failed read falls back to. */
export const DEFAULT_CATALOG: Catalog = {
	places: [
		{ id: 'main', name: 'Main Sanctuary', retired: false, version: 1 },
		{ id: 'middle', name: 'Middle Sanctuary', retired: false, version: 1 }
	],
	types: [
		{
			key: 'trad',
			name: 'Traditional',
			placeId: 'main',
			streamed: true,
			time: '',
			retired: false,
			version: 1
		},
		{
			key: 'cont',
			name: 'Contemporary',
			placeId: 'middle',
			streamed: false,
			time: '',
			retired: false,
			version: 1
		}
	],
	jobs: [...DEFAULT_JOBS],
	typeJobs: [...DEFAULT_TYPE_JOBS]
};

let current: Catalog = DEFAULT_CATALOG;

export function setCatalog(next: Catalog | null | undefined): void {
	current = next?.types?.length ? next : DEFAULT_CATALOG;
}

export const catalog = (): Catalog => current;

/**
 * A start time as the hub stores it, from `HH:MM` on a 24-hour clock (what a time field gives).
 * The same clock as Setup's times: "9:00" to "12:59" as written, afternoons on 24 hours ("17:00"),
 * so every reader of a time takes it. Services start from 7:00 am. Null when it is not one.
 */
export function hubTime(value: string): string | null {
	const m = /^(\d{1,2}):([0-5]\d)$/.exec(value.trim());
	const h = m ? Number(m[1]) : -1;
	return m && h >= 7 && h <= 23 ? `${h}:${m[2]}` : null;
}

/** The type behind a service id, retired ones included; undefined for words that are no service. */
export function findService(service: string): ServiceType | undefined {
	const key = serviceKeyOf(service);
	return (
		current.types.find((t) => t.key === key) ?? DEFAULT_CATALOG.types.find((t) => t.key === key)
	);
}

export function serviceType(service: ServiceName): ServiceType {
	return findService(service) ?? DEFAULT_CATALOG.types[0];
}

/**
 * The words people see for a service: its name in Rota setup. Anything else comes back as is. Give
 * the date wherever one date's service is named: then its title, if it has one, is said too.
 */
export function serviceName(service: string, date?: string): string {
	const type = findService(service);
	if (!type) return service;
	const title = date ? titleOn(type.key, date) : '';
	return title ? `${type.name}: ${title}` : type.name;
}

/** The title leaders gave a service on one date, '' when none. `key`: its type, or a special's row. */
export const titleOn = (key: string, date: string, dated = current.dated): string =>
	dated?.find((x) => x.field === 'title' && x.date === date.slice(0, 10) && x.type === key)
		?.value ?? '';

/** Whether a service that is usually on has been deleted from one date (`servicesOn`, slots.ts). */
export const offOn = (key: string, date: string, dated = current.dated): boolean =>
	!!dated?.some((x) => x.field === 'off' && x.date === date.slice(0, 10) && x.type === key);

/** Every service id in the leaders' order; retired ones only when asked for. */
export const serviceIds = (retired = false): ServiceName[] =>
	current.types.filter((t) => retired || !t.retired).map((t) => serviceIdOf(t.key));

/** What a special service's order, run and files are kept under, beside its row's id. */
export const SPECIAL_SERVICE = 'special';

/** Whether a service id is one of the two that have always been here. */
export const isFirstService = (id: string): boolean => Object.hasOwn(SERVICE_KEYS, id);

/** The services added in the hub that are still running. */
export const addedServices = (): ServiceName[] => serviceIds().filter((id) => !isFirstService(id));

/** The service a piece of typed or imported words means, by its current name or its old one. */
export function serviceNamed(words: string): ServiceName | null {
	const w = words.toLowerCase();
	const all = serviceIds();
	// The longest name first: "Early Traditional" is not "Traditional".
	const byName = [...all].sort((a, b) => serviceName(b).length - serviceName(a).length);
	return (
		byName.find((s) => w.includes(serviceName(s).toLowerCase())) ??
		all.find((s) => Object.hasOwn(SERVICE_KEYS, s) && w.includes(s.toLowerCase())) ??
		null
	);
}

export function placeName(id: string | null | undefined): string {
	return (id && current.places.find((p) => p.id === id)?.name) || '';
}

/** The room of a service on a date, today's when none is given ('' when none is set). */
export function roomOf(service: ServiceName, date?: string): string {
	const t = serviceType(service);
	return placeName(valueOn(current, t.key, 'place', date || churchToday()) ?? t.placeId);
}

/** The row a room is asked about: a special service may meet somewhere of its own. */
export interface PlacedRow {
	date?: string;
	special?: boolean;
	placeId?: string | null;
	placeOther?: string | null;
}

/** Where a service meets on one row: the special's own place first, else the usual room. */
export function roomFor(service: ServiceName, row?: PlacedRow | null): string {
	const own = row?.special ? row.placeOther || placeName(row.placeId) : '';
	return own || roomOf(service, row?.date);
}

/** The room of a job: one service's, or both services' rooms for a whole-Sunday job. */
export function jobRoom(service: ServiceName | 'Both services', row?: PlacedRow | null): string {
	if (service !== 'Both services') return roomFor(service, row);
	const all = inTimeOrder(serviceIds(), row?.date).map((s) => roomFor(s, row));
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

/** Whether a job is still in use (an unknown word, a typed role, counts as in use). */
export const jobInUse = (id: string): boolean => !jobRecord(id)?.retired;

/**
 * Whether a job is on the rota on a date: in use, or retired after that date. A retired job's
 * seats leave every date after the day it was retired; dates up to that day keep it as it was.
 */
export function jobOn(id: string, date: string, jobs?: readonly Job[]): boolean {
	const key = jobKeyOf(id);
	const j = jobs ? jobs.find((x) => x.key === key) : jobRecord(id);
	if (!j?.retired) return true;
	return !!j.retiredOn && !!date && date <= j.retiredOn;
}
