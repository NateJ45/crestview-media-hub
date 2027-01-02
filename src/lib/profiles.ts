// Member profiles: the shapes and rules shared by the server and the pages. Pure, no bindings.
// docs/REFERENCE.md "Profiles and team directory".
import { liveJobNames } from '#lib/job-names.js';
import type { JobTone } from '#lib/team.js';
import type { TeamId } from '#lib/teams.js';

export const PROFILE_LIMITS = {
	displayName: 40,
	bio: 280,
	does: 100,
	fact: 100,
	phone: 40,
	/** The stored avatar sizes, in pixels (square). */
	big: 256,
	small: 96,
	bigBytes: 200_000,
	smallBytes: 60_000,
	/** The picture someone picks, before the browser crops and re-encodes it. */
	pickBytes: 20_000_000
} as const;

export const AVATAR_MIMES = ['image/webp', 'image/jpeg'] as const;
export type AvatarMime = (typeof AVATAR_MIMES)[number];

/** Job colours a person may sit their initial or emblem on; '' is the house accent. */
export const AVATAR_TONES = ['', 'sound', 'pp', 'stream', 'cam', 'photo', 'video'] as const;
export type AvatarTone = '' | JobTone;
export const TONE_WORDS: Record<AvatarTone, string> = {
	'': 'Navy',
	sound: 'Teal',
	pp: 'Blue',
	stream: 'Plum',
	cam: 'Violet',
	photo: 'Olive',
	video: 'Coral'
};

/** Original drawn emblems (components/ui/Emblem.svelte): simple shapes, never emoji. */
export const EMBLEMS = [
	{ id: 'rings', label: 'Rings' },
	{ id: 'peaks', label: 'Peaks' },
	{ id: 'wave', label: 'Wave' },
	{ id: 'blocks', label: 'Blocks' },
	{ id: 'orbit', label: 'Orbit' },
	{ id: 'prism', label: 'Prism' }
] as const;
export type EmblemId = (typeof EMBLEMS)[number]['id'];

export const isEmblem = (v: unknown): v is EmblemId => EMBLEMS.some((e) => e.id === v);
export const isTone = (v: unknown): v is AvatarTone =>
	(AVATAR_TONES as readonly unknown[]).includes(v);

/** How to draw one person's avatar. No face = their initial on the house tint. */
export type Face =
	| { kind: 'photo'; id: string }
	/** No picture of their own, so their photo from the published Church staff list. */
	| { kind: 'staff'; id: string }
	| { kind: 'emblem'; emblem: EmblemId; tone: AvatarTone }
	| { kind: 'initial'; tone: AvatarTone };

/** Faces for signed-in team pages, keyed by `faceKey(rota name)`. */
export type Faces = Record<string, Face>;
export const faceKey = (name: string) => name.trim().toLowerCase();

export const avatarSrc = (id: string, size: number) =>
	`/avatar/${id}/${size <= 40 ? PROFILE_LIMITS.small : PROFILE_LIMITS.big}`;

/** Where a picture face loads from; null for a drawn face. `photo` lets a caller swap the avatar route. */
export function faceSrc(
	face: Face | null | undefined,
	size: number,
	photo: (id: string, size: number) => string = avatarSrc
): string | null {
	if (face?.kind === 'photo') return photo(face.id, size);
	if (face?.kind === 'staff')
		return `/staff-photo/${face.id}/${size <= 40 ? PROFILE_LIMITS.small : PROFILE_LIMITS.big}`;
	return null;
}

/** The picture id of a face, for the broken-image fallback; '' for a drawn face. */
export const facePictureId = (face: Face | null | undefined) =>
	face?.kind === 'photo' || face?.kind === 'staff' ? face.id : '';

export interface ProfileText {
	displayName: string;
	bio: string;
	does: string;
	fact: string;
}

export const EMPTY_TEXT: ProfileText = {
	displayName: '',
	bio: '',
	does: '',
	fact: ''
};

// Control and direction-override characters never belong in a name or a bio.
// eslint-disable-next-line no-control-regex
const UNSAFE = /[\u0000-\u0009\u000b-\u001f\u007f​‎‏‪-‮⁦-⁩]/g;

/** One line of plain text: no controls, single spaces, trimmed. */
export const oneLine = (v: unknown): string =>
	String(v ?? '')
		.replace(/\s+/g, ' ')
		.replace(UNSAFE, '')
		.trim();

/** A short paragraph: line breaks kept, at most one blank line in a row. */
export const paragraph = (v: unknown): string =>
	String(v ?? '')
		.replace(/\r\n?/g, '\n')
		.replace(UNSAFE, '')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

export type TextCheck =
	| { ok: true; value: ProfileText }
	| { ok: false; errors: Partial<Record<keyof ProfileText, string>> };

const FIELD_WORDS: Record<keyof ProfileText, string> = {
	displayName: 'your name',
	bio: 'your bio',
	does: 'what you do',
	fact: 'your fun fact'
};

export function checkText(raw: Partial<Record<keyof ProfileText, unknown>>): TextCheck {
	const value: ProfileText = {
		displayName: oneLine(raw.displayName),
		bio: paragraph(raw.bio),
		does: oneLine(raw.does),
		fact: oneLine(raw.fact)
	};
	const errors: Partial<Record<keyof ProfileText, string>> = {};
	for (const k of Object.keys(value) as (keyof ProfileText)[]) {
		const max = PROFILE_LIMITS[k];
		if (value[k].length > max)
			errors[k] = `Keep ${FIELD_WORDS[k]} to ${max} characters (it is ${value[k].length}).`;
	}
	return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/** '' is fine (no number). Otherwise digits with the usual punctuation, seven digits or more. */
export function checkPhone(
	raw: unknown
): { ok: true; value: string } | { ok: false; message: string } {
	const value = oneLine(raw);
	if (!value) return { ok: true, value };
	if (value.length > PROFILE_LIMITS.phone || !/^\+?[\d\s().-]+$/.test(value))
		return { ok: false, message: 'A phone number can only have digits, spaces and ( ) + - .' };
	if (value.replace(/\D/g, '').length < 7)
		return { ok: false, message: 'That number looks too short.' };
	return { ok: true, value };
}

/**
 * The square the cropper keeps, in the picture's own pixels. `zoom` 1 takes the largest square;
 * `x` and `y` (0 to 1) slide it across what is left over.
 */
export function cropSquare(width: number, height: number, zoom: number, x: number, y: number) {
	const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
	const side = Math.min(width, height) / clamp(zoom, 1, 4);
	return { sx: (width - side) * clamp(x, 0, 1), sy: (height - side) * clamp(y, 0, 1), side };
}

export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, '')}`;

/** The jobs a directory card shows, in the Training tab's order, with an icon each. */
export const JOB_ICONS = {
	camera: 'camera',
	sound: 'mic',
	pro: 'slides',
	stream: 'live',
	photo: 'camera',
	video: 'video'
} as const;

/** The short word for a job where the row is tight (the phone directory). */
export const JOB_SHORT: Record<keyof typeof JOB_ICONS, string> = {
	...liveJobNames({
		camera: 'camera',
		sound: 'sound',
		stream: 'stream',
		photo: 'photo',
		video: 'video'
	}),
	// "PP" is only short for the built-in name.
	pro: 'PP'
};

export interface DirectoryJob {
	job: keyof typeof JOB_ICONS;
	label: string;
	tone: string;
	level: 'trained' | 'training';
}

/** One person as the team directory shows them. Only what they share is ever in here. */
export interface DirectoryPerson {
	/** Rota name: the key, and the name on the schedule. */
	rota: string;
	/** What to call them: their display name, else the rota name, with the Roster surname. */
	name: string;
	you: boolean;
	coordinator: boolean;
	/** Role tags in words ("AV leader", "Worship leader"). */
	tags: string[];
	/** The teams they are on, in page order (AV, Creative, Worship, Youth): the page groups by these. */
	teams: TeamId[];
	/** The teams they lead (AV for an AV leader). */
	leads: TeamId[];
	jobs: DirectoryJob[];
	bio: string;
	does: string;
	fact: string;
	/** Empty unless they turned the switch on. */
	email: string;
	phone: string;
	/** For coordinators only: what is hidden just now. */
	hidden: { picture: boolean; text: boolean } | null;
	/** For coordinators only: there is something that could be hidden. */
	has: { picture: boolean; text: boolean } | null;
	/** On the hub's list of people but on no team and not on the schedule: sent only to somebody who
	 * reads that list (`rota.read`), and shown only when looked for. */
	off?: true;
	/** Listed from a team row or grant, with no Roster row: `rota` is their shown name, numbered
	 * ("Jordan Lee (2)") when somebody else already has it. */
	offRoster?: true;
	/** Their member row on a team this viewer may change, by team: what "Take off" posts. Only where
	 * the row alone puts them there (a training mark or a date keeps them on whatever it says). */
	rows?: Record<TeamId, number>;
}

/** One team on the People page: the same shape for every team. Who is on it is in `DirectoryPerson`. */
export interface PeopleTeam {
	id: TeamId;
	/** "Different people at each service", for whoever may change it; null = not theirs, or no jobs. */
	each: boolean | null;
	/** Where its jobs are changed; '' when this person may not. */
	jobsHref: string;
	/** Who could be added, behind opaque keys; null when this person may not add anyone. */
	add: { value: string; label: string }[] | null;
	/** AV, for `roster.edit`: "Add someone" is a new person with their jobs (`AddPerson`). */
	addPerson: boolean;
}

/** One list, nobody twice, by name. With a team picked, that team's leads come first. */
export function sortPeople(
	people: readonly DirectoryPerson[],
	team: TeamId | null = null
): DirectoryPerson[] {
	const rank = (p: DirectoryPerson) => (team && p.leads.includes(team) ? 0 : 1);
	return [...people].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en-US'));
}

/** The People page's "Status" filter: what a person's jobs already say on the page. */
export const PEOPLE_STATUS = {
	trained: 'Trained',
	training: 'Learning',
	none: 'No jobs yet',
	/** Only for somebody who reads the whole list (`DirectoryPerson.off`). */
	off: 'Not on the schedule'
} as const;
export type PeopleStatus = keyof typeof PEOPLE_STATUS;

/** With a job picked the status is about that job ("in training on Sound"), else about any job. */
const hasStatus = (p: DirectoryPerson, status: PeopleStatus, job: string) =>
	status === 'off'
		? !!p.off
		: status === 'none'
			? !p.jobs.length && !p.off
			: p.jobs.some((j) => j.level === status && (!job || j.job === job));

/** The directory's one filter: a team (null = everyone) and a name. Somebody who is not on the schedule
 *  (`off`) is in no plain list: typing their name finds them, or picking that status. */
export function filterPeople(
	people: readonly DirectoryPerson[],
	team: TeamId | null,
	query: string,
	job = '',
	status: PeopleStatus | '' = ''
): DirectoryPerson[] {
	const q = query.trim().toLowerCase();
	return people.filter(
		(p) =>
			(!p.off || !!q || status === 'off') &&
			(!team || p.teams.includes(team)) &&
			(!job || p.jobs.some((j) => j.job === job)) &&
			(!status || hasStatus(p, status, job)) &&
			(!q || p.name.toLowerCase().includes(q) || p.rota.toLowerCase().includes(q))
	);
}

/** A name as lowercase words, punctuation dropped ("Mary-Ann O'Neil" gives mary ann oneil). */
export const nameWords = (name: string) =>
	name
		.toLowerCase()
		.replace(/['’.]/g, '')
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);

/** Does a name fit what is typed so far? Each typed word starts one of theirs, in order; a last name
 *  shown as an initial ("Sam E.") fits the whole word it stands for. */
export function fitsName(name: string, typed: string): boolean {
	const words = nameWords(typed).filter(Boolean);
	const theirs = nameWords(name).filter(Boolean);
	return (
		words.length > 0 &&
		words.every((w, n) => {
			const t = theirs[n] ?? '';
			return !!t && (t.startsWith(w) || (n > 0 && t.length === 1 && w.startsWith(t)));
		})
	);
}

/**
 * The name the team sees: what they go by (display name or rota name) plus the Roster surname
 * (the last word of the full name), unless that name already has it. "Jess" + "Jessica Sams"
 * gives "Jess Sams". The letters that tell two people apart on the schedule give way to the name
 * they stand for ("Robin T" is "Robin Test"). No full name, or a one-word one, leaves it as it is.
 */
export function withSurname(name: string, full: string): string {
	const words = full.trim().split(/\s+/).filter(Boolean);
	if (words.length < 2) return name;
	const surname = words[words.length - 1];
	const last = nameWords(surname).join('');
	const own = nameWords(name);
	if (!last || own.includes(last)) return name;
	const short = own.length > 1 && last.startsWith(own[own.length - 1]);
	return `${short ? name.trim().replace(/\s+\S+$/, '') : name} ${surname}`;
}

export const byDirectoryOrder = (a: DirectoryPerson, b: DirectoryPerson) =>
	Number(b.coordinator) - Number(a.coordinator) || a.name.localeCompare(b.name, 'en-US');
