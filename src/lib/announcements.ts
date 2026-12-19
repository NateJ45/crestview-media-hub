// Team news: short updates coordinators and editors post instead of an email chain. Each one
// is a `documents` row (kind `announcement`, slug = a short random id), written in the shared
// editor; this file holds the pure parts shared by the server and the pages. Who sees an item
// is its audience: everyone, a team (Worship, Creative, or one added in the hub: `team:<key>`), one
// job, or one service. Pinned items stay at the top (and go in
// the Wednesday email) until the day after their "pin until" date. Pure, no bindings.
import { byServiceTime } from './service-sort.js';
import { jobName } from '#lib/catalog.js';
import { serviceName } from './catalog.js';
import type { Meta } from '#lib/server/documents.js';
import type { ServiceName } from '#lib/team.js';
import { UnknownTeamError } from '#lib/team-pick.js';
import { activeTeamIds, isBuiltInTeam, TEAM_LABELS } from '#lib/teams.js';

export const ANNOUNCEMENT_KIND = 'announcement';

export type JobName = 'Stream' | 'Sound' | 'ProPresenter' | 'Camera' | 'Photo' | 'Video';
/** A team added in the hub, as an audience. The prefix keeps a team's key apart from a job's name. */
export type TeamAudience = `team:${string}`;
export type Audience = 'all' | JobName | ServiceName | 'worship' | 'creative' | TeamAudience;

export const teamAudience = (team: string): TeamAudience => `team:${team}`;

/** The key of the hub-added team an audience names, else null. It may be retired or unknown. */
export function hubTeamOf(a: unknown): string | null {
	return typeof a === 'string' ? (/^team:([a-z][a-z0-9-]{1,23})$/.exec(a)?.[1] ?? null) : null;
}

const FIXED: { value: Audience; label: string }[] = [
	{ value: 'all', label: 'Everyone on the team' },
	{ value: 'worship', label: 'The Worship team' },
	{ value: 'creative', label: 'The Creative team' },
	{
		value: 'Sound',
		get label() {
			return jobName('sound');
		}
	},
	{
		value: 'ProPresenter',
		get label() {
			return jobName('pro');
		}
	},
	{
		value: 'Stream',
		get label() {
			return jobName('stream');
		}
	},
	{
		value: 'Camera',
		get label() {
			return jobName('camera');
		}
	},
	{
		value: 'Photo',
		get label() {
			return jobName('photo');
		}
	},
	{
		value: 'Video',
		get label() {
			return jobName('video');
		}
	},
	{
		value: 'Traditional',
		get label() {
			return `The ${serviceName('Traditional')} service`;
		}
	},
	{
		value: 'Contemporary',
		get label() {
			return `The ${serviceName('Contemporary')} service`;
		}
	}
];

const isServiceAudience = (a: Audience) => a === 'Traditional' || a === 'Contemporary';

/** The fixed audiences, the two services last and the earlier one first. */
export function fixedAudiences(): { value: Audience; label: string }[] {
	const byTime = byServiceTime();
	return FIXED.toSorted((a, b) =>
		isServiceAudience(a.value) && isServiceAudience(b.value) ? byTime(a.value, b.value) : 0
	);
}

/** Every audience to choose from now: the fixed ones, with each hub-added team in use after Creative. */
export function audienceChoices(): { value: Audience; label: string }[] {
	const fixed = fixedAudiences();
	const at = fixed.findIndex((a) => a.value === 'creative') + 1;
	const added = activeTeamIds()
		.filter((t) => !isBuiltInTeam(t))
		.map((t) => ({ value: teamAudience(t), label: `The ${TEAM_LABELS[t] ?? t} team` }));
	return [...fixed.slice(0, at), ...added, ...fixed.slice(at)];
}

/**
 * The team workspace an audience belongs to (src/lib/team-focus.ts): Creative for the Creative
 * team and its two jobs, AV for the booth jobs and the two services, none for everyone and for
 * the Worship team and a hub-added team, which has no workspace (those read the same everywhere).
 */
export function audienceTeam(a: Audience): 'av' | 'creative' | null {
	if (a === 'all' || a === 'worship' || hubTeamOf(a)) return null;
	if (a === 'creative' || a === 'Photo' || a === 'Video') return 'creative';
	// The booth jobs and the two services are AV's; a value that is no audience is refused.
	if (!isAudience(a)) throw new UnknownTeamError(a);
	return 'av';
}

/** An audience a post may be given now: a retired or unknown team is not one. */
export const isAudience = (v: unknown): v is Audience =>
	audienceChoices().some((a) => a.value === v);

/**
 * The audience a stored post has. A team's post stays that team's when the team is retired or the
 * team list could not be read: it is then shown to nobody but the leaders, never to everyone.
 */
export function storedAudience(v: unknown): Audience {
	return isAudience(v) || hubTeamOf(v) ? (v as Audience) : 'all';
}

/** "For everyone", "For Sound", "For the Traditional service". */
export function audienceWords(a: Audience): string {
	if (a === 'all') return 'For everyone';
	if (a === 'worship') return 'For the Worship team';
	if (a === 'creative') return 'For the Creative team';
	const team = hubTeamOf(a);
	if (team) return `For the ${TEAM_LABELS[team] ?? team} team`;
	if (a === 'Traditional' || a === 'Contemporary') return `For the ${serviceName(a)} service`;
	return `For ${a}`;
}

/** The editor's toolbar: words, lists, a picture, a link, a box. No headings: these are short. */
export const ANNOUNCEMENT_BLOCKS = [
	'bold',
	'italic',
	'link',
	'bullets',
	'picture',
	'tip',
	'careful',
	'guide',
	'undo',
	'redo'
] as const;

export interface AnnouncementMeta {
	audience: Audience;
	/** yyyy-MM-dd: pinned through the end of this day; null = not pinned. */
	pinUntil: string | null;
	/** An optional cover picture, `media:<id>` (the rule is `mediaUsable`, see server/news-cover.ts). */
	cover?: string;
	/** A leader's "Nobody is in this picture" tick, for a cover with no release. Only with a cover. */
	coverNoPeople?: boolean;
	/** yyyy-MM-dd of the meeting when this post is meeting minutes (it gets the minutes banner), else absent. */
	minutes?: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The library id inside `media:<id>`, else null. */
export function coverId(ref: unknown): string | null {
	const r = typeof ref === 'string' ? /^media:([a-z0-9][a-z0-9-]{0,63})$/.exec(ref) : null;
	return r ? r[1] : null;
}

export function readAnnouncementMeta(meta: Meta | null | undefined): AnnouncementMeta {
	const m = (meta ?? {}) as Record<string, unknown>;
	const out: AnnouncementMeta = {
		audience: storedAudience(m.audience),
		pinUntil: typeof m.pinUntil === 'string' && DAY.test(m.pinUntil) ? m.pinUntil : null
	};
	if (coverId(m.cover)) {
		out.cover = m.cover as string;
		if (m.coverNoPeople === true) out.coverNoPeople = true;
	}
	if (typeof m.minutes === 'string' && DAY.test(m.minutes)) out.minutes = m.minutes;
	return out;
}

export const isPinned = (m: AnnouncementMeta, today: string) => !!m.pinUntil && m.pinUntil >= today;

/** What a person's audience check needs: the jobs and services they do. */
export interface Reader {
	/** Everything shows for coordinators, admins and editors (they write these). */
	seesAll: boolean;
	jobs: ReadonlySet<string>;
	services: ReadonlySet<string>;
	/** Holds a worship role (or coordinates): sees items for the Worship team. */
	worship: boolean;
	/** On the Creative team (or coordinates): sees items for the Creative team. Optional for old callers. */
	creative?: boolean;
	/** The hub-added teams they are on (`dataTeamsOf`): sees items for those teams. */
	teams?: ReadonlySet<string>;
}

export function fitsReader(a: Audience, r: Reader): boolean {
	if (a === 'all' || r.seesAll) return true;
	if (a === 'worship') return r.worship;
	if (a === 'creative') return !!r.creative;
	const team = hubTeamOf(a);
	if (team) return !!r.teams?.has(team);
	return r.jobs.has(a) || r.services.has(a);
}

/** One published item as the team sees it. */
export interface NewsItem {
	slug: string;
	title: string;
	body: string;
	audience: Audience;
	pinned: boolean;
	pinUntil: string | null;
	/** The cover as saved (`media:<id>`), or '': not yet checked for use. */
	cover: string;
	coverNoPeople: boolean;
	/** Meeting date (yyyy-MM-dd) for minutes posts, else ''. */
	minutes: string;
	publishedAt: string;
	by: string;
	/** Published after the reader last opened Team news. */
	unread: boolean;
}

/** Pinned first, then newest first. */
export function sortNews<T extends Pick<NewsItem, 'pinned' | 'publishedAt' | 'slug'>>(
	items: T[]
): T[] {
	return [...items].sort(
		(a, b) =>
			Number(b.pinned) - Number(a.pinned) ||
			b.publishedAt.localeCompare(a.publishedAt) ||
			a.slug.localeCompare(b.slug)
	);
}

/** A short random slug: permanent, used in /my/news/<slug> links. */
export function newSlug(): string {
	const a = 'abcdefghjkmnpqrstuvwxyz';
	const b = `${a}23456789`;
	// Rejection sampling: a byte is used only below the largest multiple of the alphabet size,
	// so every character is equally likely (no modulo bias).
	const pick = (alphabet: string) => {
		const limit = 256 - (256 % alphabet.length);
		let x: number;
		do x = crypto.getRandomValues(new Uint8Array(1))[0];
		while (x >= limit);
		return alphabet[x % alphabet.length];
	};
	return pick(a) + Array.from({ length: 7 }, () => pick(b)).join('');
}
