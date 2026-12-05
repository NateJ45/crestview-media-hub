// Galleries for staff (docs/REFERENCE.md "Galleries"): a leader picks library pictures into a named set and
// shares it with church staff and chosen teams. Pure: no server imports, so the rules are unit
// tested and the pages share them.
//
// Who sees a gallery is ONE function, `mayViewGallery`, never a role-name compare in a page:
// managers (`galleries.manage`) see every active gallery; church staff see the ones shared with
// staff; a person on a chosen team (any level) sees the ones shared with that team. A picture
// is read live from the library at view time and shown only while `isPublicReady`, so one that
// is later held (the under-18 hold), withdrawn or archived drops out by itself.
import { can, type AnyRole } from '#lib/capabilities.js';
import { TEAM_LABELS, type TeamId } from '#lib/teams.js';

/** The teams a gallery can be shared with. Youth is left out: the youth roles open the youth board only. */
export const GALLERY_TEAMS: readonly TeamId[] = ['av', 'creative', 'worship'];

export const GALLERY_LIMITS = { title: 80, note: 300, pictures: 300, links: 20 };

/** Links last this long at most; the leader picks one of these. */
export const LINK_DAYS = [7, 14, 30, 90] as const;
export type LinkDays = (typeof LINK_DAYS)[number];
export const DEFAULT_LINK_DAYS: LinkDays = 14;

export type Gallery = {
	id: string;
	title: string;
	note: string;
	status: 'active' | 'archived';
	shareStaff: boolean;
	teams: TeamId[];
	/** A count, never who. */
	downloads: number;
	createdAt: string;
	updatedAt: string;
};

export const isGalleryId = (id: string) => /^[0-9a-f]{16}$/.test(id);

/** The audience words for a leader's list and a viewer's heading. */
export function audienceWords(g: Pick<Gallery, 'shareStaff' | 'teams'>): string {
	const parts: string[] = [];
	if (g.shareStaff) parts.push('Church staff');
	for (const t of g.teams) parts.push(TEAM_LABELS[t]);
	return parts.length ? parts.join(', ') : 'Only leaders';
}

/** Parse the stored teams column; unknown ids are dropped, order follows TEAM_IDS. */
export function teamsFromJson(json: string): TeamId[] {
	try {
		const raw: unknown = JSON.parse(json);
		if (!Array.isArray(raw)) return [];
		return GALLERY_TEAMS.filter((t) => raw.includes(t));
	} catch {
		return [];
	}
}

export function teamsToJson(teams: readonly string[]): string {
	return JSON.stringify(GALLERY_TEAMS.filter((t) => teams.includes(t)));
}

export const pickTeams = (values: readonly unknown[]): TeamId[] =>
	GALLERY_TEAMS.filter((t) => values.includes(t));

/** Which teams a person is on, from their roles (any level). */
export function teamsOf(roles: readonly AnyRole[]): TeamId[] {
	return GALLERY_TEAMS.filter((t) => roles.some((r) => r === `${t}:member` || r === `${t}:lead`));
}

/** The one rule for who sees a gallery. Archived ones are only for managers. */
export function mayViewGallery(
	roles: readonly AnyRole[],
	g: Pick<Gallery, 'status' | 'shareStaff' | 'teams'>
): boolean {
	if (can(roles, 'galleries.manage')) return true;
	if (g.status !== 'active' || !can(roles, 'galleries.read')) return false;
	if (g.shareStaff && roles.includes('viewer')) return true;
	const mine = teamsOf(roles);
	return g.teams.some((t) => mine.includes(t));
}

export type GalleryCheck =
	| { ok: true; title: string; note: string; shareStaff: boolean; teams: TeamId[] }
	| { ok: false; message: string; field: 'title' | 'note' };

/** The server's check of a gallery's own fields. */
export function checkGalleryFields(input: {
	title: unknown;
	note: unknown;
	shareStaff?: unknown;
	teams?: unknown;
}): GalleryCheck {
	const title = typeof input.title === 'string' ? input.title.replace(/\s+/g, ' ').trim() : '';
	const note = typeof input.note === 'string' ? input.note.replace(/\s+/g, ' ').trim() : '';
	if (!title) return { ok: false, field: 'title', message: 'Give the gallery a name.' };
	if (title.length > GALLERY_LIMITS.title)
		return {
			ok: false,
			field: 'title',
			message: `The name can be up to ${GALLERY_LIMITS.title} characters.`
		};
	if (note.length > GALLERY_LIMITS.note)
		return {
			ok: false,
			field: 'note',
			message: `The note can be up to ${GALLERY_LIMITS.note} characters.`
		};
	return {
		ok: true,
		title,
		note,
		shareStaff: input.shareStaff === true || input.shareStaff === 'on',
		teams: pickTeams(Array.isArray(input.teams) ? input.teams : [])
	};
}

/** A file name for one download: the gallery's words, a number, never a picture's description. */
export function downloadName(gallery: string, n: number, ext = 'jpg'): string {
	const slug =
		gallery
			.normalize('NFKD')
			.replace(/[^A-Za-z0-9]+/g, '-')
			.replace(/^-+|-+$/g, '')
			.toLowerCase()
			.slice(0, 40) || 'gallery';
	return `${slug}-${String(n).padStart(2, '0')}.${ext}`;
}

/** The address of a link a leader hands out. */
export const shareHref = (token: string) => `/gs/${token}`;
