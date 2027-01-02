// Church staff (docs/REFERENCE.md "Profiles and team directory"). One `documents` row, kind `staff`, slug
// `church-staff`, the whole list in `meta.items`, edited at /admin/content/staff with
// ListEditor. The team directory (/my/team, team.directory) shows the PUBLISHED list under the
// team table: name, job title and a work email. Nowhere else: never public, never the worship
// team, never search.
//
// Each item may carry a `photo`: a random 32-hex id made by the server on upload, never typed.
// Files live in R2 `staff/<photo>/<size>` (the avatar sizes) and are served only through
// /staff-photo/<id>/<size> (team.directory, and only while the PUBLISHED list uses the id).
//
// Pure: no server imports. The code default is an EMPTY list (the section is then hidden): real
// names and emails are typed into the hub, never committed. Placeholder names only in tests.
import { nameWords } from '#lib/people-list.js';
import { PROFILE_LIMITS } from '#lib/profiles.js';
import {
	assignIds,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';

export const STAFF_KIND = 'staff';
export const STAFF_SLUG = 'church-staff';
export const STAFF_TITLE = 'Church staff';
export const MAX_STAFF = 60;

export const STAFF_LIMITS = { name: 80, title: 100, email: 120 };

/** A photo id: 32 lowercase hex characters, made by the server on upload. */
export const STAFF_PHOTO_RE = /^[0-9a-f]{32}$/;

/** Where a staff photo is served from (the same two sizes as avatars). */
export const staffPhotoSrc = (id: string, size: number) =>
	`/staff-photo/${id}/${size <= 40 ? PROFILE_LIMITS.small : PROFILE_LIMITS.big}`;

/** A stored item, as ListEditor edits it (flat strings). */
export type StaffItem = ListItem & {
	name?: string;
	title?: string;
	email?: string;
	/** Optional photo id (STAFF_PHOTO_RE), set by the photo control, not a text field. */
	photo?: string;
};

/** What the directory gets: live items with a name, in the list's order. */
export interface StaffMember {
	id: string;
	name: string;
	title: string;
	email: string;
	/** Photo id, or '' for the initial. */
	photo: string;
}

export const STAFF_FIELDS: ListField[] = [
	{
		key: 'name',
		label: 'Name',
		hint: 'As the church writes it, for example "Pastor Sam Lee".',
		type: 'text',
		required: true,
		max: STAFF_LIMITS.name
	},
	{
		key: 'title',
		label: 'Job title',
		hint: 'Optional. For example "Director of Music".',
		type: 'text',
		max: STAFF_LIMITS.title
	},
	{
		key: 'email',
		label: 'Work email',
		hint: 'Optional. Their church address, as published by the church. Never a personal one.',
		type: 'text',
		max: STAFF_LIMITS.email
	}
];

export function defaultStaffItems(): StaffItem[] {
	return [];
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const live = <T extends ListItem>(items: T[]) => items.filter((i) => !i.archived);
const KEYS = STAFF_FIELDS.map((f) => f.key);

/** A plain address check: one @, no spaces, a dot in the domain. */
export function isEmail(v: string): boolean {
	return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]+$/.test(v);
}

/** Keeps only the known keys, trims text, gives every item a permanent id. */
export function cleanStaffItems(raw: unknown): StaffItem[] {
	if (!Array.isArray(raw)) return [];
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, MAX_STAFF)
		.map((r) => {
			const it: StaffItem = { id: str(r.id) };
			for (const k of KEYS) it[k] = str(r[k]);
			const photo = str(r.photo);
			if (STAFF_PHOTO_RE.test(photo)) it.photo = photo;
			if (r.archived === true) it.archived = true;
			return it;
		});
	const seen = new Set<string>();
	return assignIds(cleaned).map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `staff-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type StaffCheck =
	{ ok: true; items: StaffItem[] } | { ok: false; problems: ListProblems; message: string };

/** The server's check before a save. An empty list is allowed: the section is then hidden. */
export function validateStaffItems(raw: unknown): StaffCheck {
	if (!Array.isArray(raw))
		return { ok: false, problems: {}, message: 'The list did not arrive. Try again.' };
	const items = cleanStaffItems(raw);
	const problems = validateItems(items, STAFF_FIELDS);
	for (const i of live(items)) {
		const email = str(i.email);
		if (email && !isEmail(email)) (problems[i.id] ??= {}).email ??= 'Check the email address.';
	}
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** A stored list, or null when it is missing or not valid. */
export function readStaffItems(meta: unknown): StaffItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	if (!Array.isArray(raw)) return null;
	const checked = validateStaffItems(raw);
	return checked.ok ? checked.items : null;
}

/** Items as the directory shows them: live only, with a name, in the editor's order. */
export function toStaff(items: StaffItem[]): StaffMember[] {
	return live(items)
		.map((i) => {
			const email = str(i.email);
			return {
				id: i.id,
				name: str(i.name),
				title: str(i.title),
				email: isEmail(email) ? email : '',
				photo: STAFF_PHOTO_RE.test(str(i.photo)) ? str(i.photo) : ''
			};
		})
		.filter((s) => s.name);
}

/** The published list, or none: an unsaved or invalid list shows nothing. */
export function resolveStaff(meta: unknown): StaffMember[] {
	const items = meta === undefined ? null : readStaffItems(meta);
	return items ? toStaff(items) : [];
}

/**
 * The photo of the ONE published staff member who is this Roster person: same surname as the
 * full name, and a first word that is their rota name or the full name's first word ("Jess Sams"
 * is rota Jess, full "Jessica Sams"). A title word ("Pastor") is skipped. None, or two matches,
 * gives ''. With no usable full name, a rota name of two or more words ("Sara Jane") matches
 * the one staff member whose name holds all of them ("Pastor Sara Jane Example").
 */
export function staffPhotoFor(
	person: { rota: string; full: string },
	staff: readonly StaffMember[]
): string {
	const full = nameWords(person.full);
	if (full.length < 2) {
		const rota = nameWords(person.rota);
		if (rota.length < 2) return '';
		const byRota = staff.filter((s) => {
			const w = nameWords(s.name);
			return s.photo && w.length > rota.length && rota.every((x) => w.includes(x));
		});
		return byRota.length === 1 ? byRota[0].photo : '';
	}
	const surname = full[full.length - 1];
	const firsts = new Set([full[0], ...nameWords(person.rota)]);
	const hits = staff.filter((s) => {
		const w = nameWords(s.name);
		return (
			s.photo &&
			w.length >= 2 &&
			w[w.length - 1] === surname &&
			w.slice(0, -1).some((x) => firsts.has(x))
		);
	});
	return hits.length === 1 ? hits[0].photo : '';
}

/** The directory's name box filters staff by name and job title too. */
export function filterStaff(staff: readonly StaffMember[], query: string): StaffMember[] {
	const q = query.trim().toLowerCase();
	if (!q) return [...staff];
	return staff.filter((s) => s.name.toLowerCase().includes(q) || s.title.toLowerCase().includes(q));
}
