// Gear: the words, shapes and checks shared by the server and the pages. Pure, no bindings.
// docs/REFERENCE.md "Gear, faults and panic cards". There are on purpose no fields for serial numbers,
// passwords, IP addresses or prices.

export const GEAR_KINDS = [
	'desk',
	'mic',
	'speaker',
	'camera',
	'computer',
	'switcher',
	'screen',
	'cable',
	'stream',
	'light',
	'other'
] as const;
export type GearKind = (typeof GEAR_KINDS)[number];

export const GEAR_KIND_WORDS: Record<GearKind, string> = {
	desk: 'Sound desk',
	mic: 'Microphone',
	speaker: 'Speaker or monitor',
	camera: 'Camera',
	computer: 'Computer',
	switcher: 'Video switcher',
	screen: 'Screen or projector',
	cable: 'Cable or adapter',
	stream: 'Stream box',
	light: 'Light',
	other: 'Something else'
};

/** The jobs that use gear; the values are the job colour stems in app.css. */
export const GEAR_JOBS = ['sound', 'pp', 'cam', 'stream', 'photo', 'video'] as const;
export type GearJob = (typeof GEAR_JOBS)[number];

export const GEAR_JOB_WORDS: Record<GearJob, string> = {
	sound: 'Sound',
	pp: 'ProPresenter',
	cam: 'Camera',
	stream: 'Stream',
	photo: 'Photo',
	video: 'Video'
};

export const ANY_JOB_WORDS = 'Any job';
export const jobWords = (job: GearJob | ''): string => (job ? GEAR_JOB_WORDS[job] : ANY_JOB_WORDS);

export const GEAR_STATES = ['working', 'watch', 'out'] as const;
export type GearState = (typeof GEAR_STATES)[number];

export const GEAR_STATE_WORDS: Record<GearState, string> = {
	working: 'Working',
	watch: 'Watch it',
	out: 'Out of action'
};

/** Rooms offered as suggestions; any short words are allowed. */
export const GEAR_ROOMS = ['Main Sanctuary', 'Middle Sanctuary'] as const;

export const GEAR_LIMITS = { name: 60, room: 40, purpose: 300, notes: 1000, guides: 6 };

export interface GearItem {
	id: string;
	name: string;
	kind: GearKind;
	job: GearJob | '';
	room: string;
	purpose: string;
	/** Wiki slugs. */
	guides: string[];
	/** `media:<id>` from the media library, or empty (the kind's icon shows). */
	photo: string;
	/** The year it went in. A year only: never a price or a serial. */
	installedYear: number | null;
	state: GearState;
	updatedAt: string;
	updatedBy: string;
	archivedAt: string | null;
}

/** What coordinators see on top. Never send this to a volunteer. */
export interface GearItemPrivate extends GearItem {
	notes: string;
}

export interface GearInput {
	name: string;
	kind: string;
	job: string;
	room: string;
	purpose: string;
	guides: string[];
	photo?: string;
	installedYear?: string | number | null;
	state: string;
	notes: string;
}

export interface GearClean {
	name: string;
	kind: GearKind;
	job: GearJob | '';
	room: string;
	purpose: string;
	guides: string[];
	photo: string;
	installedYear: number | null;
	state: GearState;
	notes: string;
}

export const GEAR_PHOTO_RE = /^media:[a-z0-9][a-z0-9-]{0,63}$/;

export type GearProblems = Partial<Record<keyof GearInput, string>>;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export function cleanGearInput(
	input: GearInput
): { ok: true; value: GearClean } | { ok: false; problems: GearProblems } {
	const problems: GearProblems = {};
	const name = oneLine(input.name);
	const room = oneLine(input.room);
	const purpose = input.purpose.trim();
	const notes = input.notes.trim();
	const guides = [...new Set(input.guides.filter(Boolean))];

	if (!name) problems.name = 'Give it a name.';
	else if (name.length > GEAR_LIMITS.name) problems.name = 'Use a shorter name.';
	if (!GEAR_KINDS.includes(input.kind as GearKind))
		problems.kind = 'Pick what kind of thing it is.';
	if (input.job && !GEAR_JOBS.includes(input.job as GearJob)) problems.job = 'Pick a job.';
	if (room.length > GEAR_LIMITS.room) problems.room = 'Use a shorter room name.';
	if (purpose.length > GEAR_LIMITS.purpose) problems.purpose = 'Keep it to a sentence or two.';
	if (notes.length > GEAR_LIMITS.notes) problems.notes = 'That note is too long.';
	if (guides.length > GEAR_LIMITS.guides || guides.some((g) => !SLUG_RE.test(g)))
		problems.guides = `Pick up to ${GEAR_LIMITS.guides} guides.`;
	const photo = (input.photo ?? '').trim();
	if (photo && !GEAR_PHOTO_RE.test(photo)) problems.photo = 'Pick a picture from the library.';
	const yearText = String(input.installedYear ?? '').trim();
	const installedYear = yearText ? Number(yearText) : null;
	if (
		installedYear !== null &&
		(!Number.isInteger(installedYear) || installedYear < 1950 || installedYear > 2100)
	)
		problems.installedYear = 'Use a year, such as 2021.';
	if (!GEAR_STATES.includes(input.state as GearState)) problems.state = 'Pick a state.';

	if (Object.keys(problems).length) return { ok: false, problems };
	return {
		ok: true,
		value: {
			name,
			kind: input.kind as GearKind,
			job: input.job as GearJob | '',
			room,
			purpose,
			guides,
			photo,
			installedYear,
			state: input.state as GearState,
			notes
		}
	};
}

/** No 0/o, 1/l/i: a sticker may have to be typed in by hand. */
const ID_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz';
export const GEAR_ID_RE = /^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/;

export function newGearId(): string {
	const bytes = crypto.getRandomValues(new Uint8Array(6));
	return Array.from(bytes, (b) => ID_ALPHABET[b % ID_ALPHABET.length]).join('');
}

/** The permanent short path printed on a sticker. */
export const gearPath = (id: string) => `/g/${id}`;
export const gearHref = (id: string) => `/my/gear/${id}`;
