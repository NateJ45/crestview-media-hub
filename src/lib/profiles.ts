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
	/** Names one row of the list, never twice: the rota name, or for someone off the Roster their
	 * shown name, numbered when another row already has it. */
	key: string;
	/** Rota name, the name on the schedule. */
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
	/** Listed from a team row or grant, with no Roster row: `rota` is only their shown name. */
	offRoster?: true;
}

export type DirectoryFilter = 'all' | 'coordinators' | `team:${TeamId}` | keyof typeof JOB_ICONS;

export const DIRECTORY_SORTS = ['name', 'team'] as const;
export type DirectorySort = (typeof DIRECTORY_SORTS)[number];

/** One list either way, nobody twice: by name, or by first team (its leads first), then name.
 * Under a team chip (`leadTeam`) that team's leads come first. */
export function sortPeople(
	people: readonly DirectoryPerson[],
	sort: DirectorySort,
	leadTeam: TeamId | null = null
): DirectoryPerson[] {
	const order: readonly TeamId[] = ['av', 'creative', 'worship', 'youth'];
	const teamOf = (p: DirectoryPerson) => leadTeam ?? order.find((t) => p.teams.includes(t));
	const rank = (p: DirectoryPerson) => {
		const t = teamOf(p);
		const place = sort === 'team' && t ? order.indexOf(t) : 0;
		const first = leadTeam !== null || sort === 'team';
		return place * 2 + (first && t && p.leads.includes(t) ? 0 : 1);
	};
	return [...people].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en-US'));
}

/** The directory's chips (everyone, AV leaders, a team or a job) and name box. */
export function filterPeople(
	people: readonly DirectoryPerson[],
	filter: DirectoryFilter,
	query: string
): DirectoryPerson[] {
	const q = query.trim().toLowerCase();
	return people.filter(
		(p) =>
			(filter === 'all' ||
				(filter === 'coordinators'
					? p.coordinator
					: filter.startsWith('team:')
						? p.teams.includes(filter.slice(5) as TeamId)
						: p.jobs.some((j) => j.job === filter))) &&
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

/**
 * The name the team sees: what they go by (display name or rota name) plus the Roster surname
 * (the last word of the full name), unless that name already has it. "Jess" + "Jessica Sams"
 * gives "Jess Sams". No full name, or a one-word one, leaves the name as it is.
 */
export function withSurname(name: string, full: string): string {
	const words = full.trim().split(/\s+/).filter(Boolean);
	if (words.length < 2) return name;
	const surname = words[words.length - 1];
	const last = nameWords(surname).join('');
	if (!last || nameWords(name).includes(last)) return name;
	return `${name} ${surname}`;
}

export const byDirectoryOrder = (a: DirectoryPerson, b: DirectoryPerson) =>
	Number(b.coordinator) - Number(a.coordinator) || a.name.localeCompare(b.name, 'en-US');
