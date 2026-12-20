// Website and words (/admin/content): the one list of everything a leader can word, with the old
// Public pages, Job wording, Social lists and Brand kit pages now as rows of it (step 11, part 4).
// Pure, so the load, the screen and the specs share one set of rules. Each part keeps the
// capability of the page it came from; `wordsParts` is the one place that says who gets what, and
// the load leaves a part out of the data when its flag is false (never drawn then hidden).
import { can, type AnyRole } from './capabilities.js';
import { CONTENT_GROUPS, type ContentGroup } from './content-registry.js';
import type { ListGroup, ListRowData, RowState } from './content-list.js';

/** The kinds of row this page adds to the registry's own rows. */
export const WORD_KINDS = ['pages', 'jobs', 'social', 'brand'] as const;
export type WordKind = (typeof WORD_KINDS)[number];

/** The "Show" menu: one view per kind, then the registry's own groups. */
export type ShowKey = 'all' | WordKind | ContentGroup;

/** What the "Show" menu calls each view. */
export const SHOW_WORDS: Record<ShowKey, string> = {
	all: 'Everything',
	pages: 'Public pages',
	jobs: 'Job wording',
	social: 'Social lists',
	brand: 'Brand kit',
	public: 'Public site',
	booth: 'Sundays in the booth',
	academy: 'Academy',
	team: 'Team',
	emails: 'Emails',
	settings: 'Settings'
};

/** The order of the menu after "Everything". */
export const SHOW_ORDER: ShowKey[] = [
	'pages',
	'jobs',
	'social',
	'brand',
	'public',
	'booth',
	'academy',
	'team',
	'emails',
	'settings'
];

/** The registry row each kind's rows stand in for, and the group they sit in under Everything. */
export const WORD_HOME: Record<WordKind, { replaces: string; group: ContentGroup }> = {
	pages: { replaces: 'pages', group: 'public' },
	jobs: { replaces: 'jobs', group: 'public' },
	social: { replaces: 'social', group: 'team' },
	brand: { replaces: 'brand', group: 'team' }
};

/** Who may open which part: the capability of the old page it came from. */
export interface WordsParts {
	/** Public pages and Job wording (`pages.edit`). */
	pages: boolean;
	jobs: boolean;
	/** The main social lists (`social.manage`). */
	social: boolean;
	/** The youth lists (`social.youth.approve`, and only while the youth switch is on). */
	youth: boolean;
	/** The brand kit lists (`brand.edit`). */
	brand: boolean;
}
export function wordsParts(roles: readonly AnyRole[], youthOn: boolean): WordsParts {
	return {
		pages: can(roles, 'pages.edit'),
		jobs: can(roles, 'pages.edit'),
		social: can(roles, 'social.manage'),
		youth: youthOn && can(roles, 'social.youth.approve'),
		brand: can(roles, 'brand.edit')
	};
}

/** A state chip: the `state-*` key gives the glyph and hue, the label is the old page's own word. */
export type WordChip = { state: string; label: string };

/** One row of the list. Everything the screen needs; nothing about people beyond who last edited. */
export interface WordRow extends ListRowData {
	id: string;
	kind: WordKind;
	/** The registry row this stands in for under Everything, and the group it sits in. */
	replaces: string;
	group: ContentGroup;
	href: string;
	by: string | null;
	at: string | null;
	chip: WordChip;
	/** Where people see it (social and brand lists). */
	where: string;
	/** The sub-heading it sits under in its own view (the social lists' four). */
	section: string;
	/** A plan to publish, in words (public pages only). */
	planned: string | null;
	/** The public address (public pages only), for "See it live". */
	path: string | null;
}

const BUILT_IN: WordChip = { state: 'state-built-in', label: 'Built-in' };

const base = (kind: WordKind) => ({
	kind,
	replaces: WORD_HOME[kind].replaces,
	group: WORD_HOME[kind].group,
	where: '',
	section: kind,
	planned: null,
	path: null
});

export interface PageLike {
	slug: string;
	label: string;
	path: string;
	status: 'missing' | 'draft' | 'published' | 'archived';
	editedBy: string | null;
	editedAt: string | null;
	hasChanges: boolean;
	scheduledWhen: string | null;
}
/** A public page's row. The chip words are the old Public pages screen's. */
export function pageWordRow(p: PageLike): WordRow {
	const live = p.status === 'published';
	const chip: WordChip =
		p.status === 'missing'
			? BUILT_IN
			: p.status === 'archived'
				? { state: 'state-built-in', label: 'Archived' }
				: p.status === 'draft'
					? { state: 'state-draft', label: 'Draft' }
					: p.hasChanges
						? { state: 'state-unpublished', label: 'Changes not live' }
						: { state: 'state-live', label: 'Published' };
	const rowState: RowState | null = p.scheduledWhen
		? 'scheduled'
		: live && p.hasChanges
			? 'changes'
			: live
				? 'live'
				: p.status === 'draft'
					? 'draft'
					: null;
	return {
		...base('pages'),
		id: `page-${p.slug}`,
		name: p.label,
		hint: `The ${p.label} page, at ${p.path}.`,
		href: `/admin/pages/${p.slug}`,
		by: p.status === 'missing' ? null : p.editedBy,
		at: p.status === 'missing' ? null : p.editedAt,
		chip,
		rowState,
		planned: p.scheduledWhen ? `Goes live ${p.scheduledWhen}` : null,
		path: p.path
	};
}

export interface JobLike {
	key: string;
	name: string;
	state: 'code' | 'draft' | 'live' | 'changes';
	editedBy: string | null;
	editedAt: string | null;
}
const JOB_CHIP: Record<JobLike['state'], WordChip> = {
	code: { state: 'state-built-in', label: 'Built-in words' },
	live: { state: 'state-live', label: 'Live' },
	changes: { state: 'state-unpublished', label: 'Unpublished changes' },
	draft: { state: 'state-draft', label: 'Draft, not live yet' }
};
const JOB_STATE: Record<JobLike['state'], RowState | null> = {
	code: null,
	live: 'live',
	changes: 'changes',
	draft: 'draft'
};
/** A job's wording row. The chip words are the old Job wording screen's. */
export function jobWordRow(j: JobLike): WordRow {
	return {
		...base('jobs'),
		id: `job-${j.key}`,
		name: `${j.name} wording`,
		hint: `What the ${j.name} job says on the public site.`,
		href: `/admin/content/jobs/${j.key}`,
		by: j.editedBy,
		at: j.editedAt,
		chip: JOB_CHIP[j.state],
		rowState: JOB_STATE[j.state]
	};
}

export interface DocLike {
	published: boolean;
	hasChanges: boolean;
	updatedBy: string | null;
	updatedAt: string | null;
}
export interface ListDefLike {
	key: string;
	title: string;
	hint: string;
	where: string;
}

/** The four sub-headings of the social lists, by what a person is looking for. */
export const SOCIAL_SECTIONS: { key: string; label: string; keys: string[] }[] = [
	{
		key: 'check',
		label: 'Checklists before posting',
		keys: ['reel', 'carousel', 'photo-dump', 'event', 'graphic']
	},
	{ key: 'words', label: 'Words to borrow', keys: ['hooks', 'captions'] },
	{
		key: 'playbook',
		label: 'Rules and playbook',
		keys: ['policy', 'formats', 'audiences', 'voice']
	},
	{ key: 'youth', label: 'Youth account', keys: ['youth-check', 'youth-hooks', 'youth-worry'] }
];
/** A list added later still shows, under its own heading, until it is given a group. */
export const SOCIAL_MORE = { key: 'more', label: 'More lists' };
export const sectionOfSocial = (key: string): string =>
	SOCIAL_SECTIONS.find((s) => s.keys.includes(key))?.key ?? SOCIAL_MORE.key;

/**
 * A social or brand list's row. Its state words are the old lists' own ("Live", "Built-in",
 * "Changes not live"); a list nobody has saved is the built-in one.
 */
export function listWordRow(
	kind: 'social' | 'brand',
	def: ListDefLike,
	doc: DocLike | null,
	href: string
): WordRow {
	const unpublished = Boolean(doc && (!doc.published || doc.hasChanges));
	const chip: WordChip = unpublished
		? { state: 'state-unpublished', label: 'Changes not live' }
		: doc?.published
			? { state: 'state-live', label: 'Live' }
			: BUILT_IN;
	const rowState: RowState | null = !doc
		? null
		: !doc.published
			? 'draft'
			: doc.hasChanges
				? 'changes'
				: 'live';
	return {
		...base(kind),
		id: `${kind}-${def.key}`,
		name: def.title,
		hint: def.hint,
		href,
		by: doc?.updatedBy ?? null,
		at: doc?.updatedAt ?? null,
		chip,
		rowState,
		where: def.where,
		section: kind === 'social' ? sectionOfSocial(def.key) : 'brand'
	};
}

/** A row of the Everything and group views: the registry's own, or one of the above. */
export interface ShownRow extends ListRowData {
	id: string;
	href: string;
	by: string | null;
	at: string | null;
	/** Only the rows this page adds; a registry row's chip comes from its `rowState`. */
	chip?: WordChip;
	where?: string;
	planned?: string | null;
}

/**
 * The registry's groups with each of Public pages, Job wording, Social lists and Brand kit replaced
 * by its own rows, in the same place. A part the person has but the registry does not show them
 * (the youth lists, for someone with no say in the main lists) joins its group, made in the
 * registry's order if it is not there.
 */
export function expandGroups(
	groups: readonly ListGroup<ShownRow>[],
	words: readonly WordRow[]
): ListGroup<ShownRow>[] {
	const homes = new Set<string>(WORD_KINDS.map((k) => WORD_HOME[k].replaces));
	const out: ListGroup<ShownRow>[] = groups.map((g) => ({
		...g,
		rows: g.rows.flatMap((r) => (homes.has(r.id) ? words.filter((w) => w.replaces === r.id) : [r]))
	}));
	const placed = new Set(out.flatMap((g) => g.rows.map((r) => r.id)));
	for (const w of words) {
		if (placed.has(w.id)) continue;
		let g = out.find((x) => x.key === w.group);
		if (!g) {
			const label = CONTENT_GROUPS.find((c) => c.key === w.group)?.label ?? w.group;
			g = { key: w.group, label, rows: [] };
			out.push(g);
			out.sort(
				(a, b) =>
					CONTENT_GROUPS.findIndex((c) => c.key === a.key) -
					CONTENT_GROUPS.findIndex((c) => c.key === b.key)
			);
		}
		g.rows.push(w);
		placed.add(w.id);
	}
	return out.filter((g) => g.rows.length > 0);
}

/** The rows of one kind as the sub-headings its own view draws (social has four; the rest one). */
export function kindGroups(kind: WordKind, words: readonly WordRow[]): ListGroup<ShownRow>[] {
	const mine = words.filter((w) => w.kind === kind);
	if (kind === 'social') {
		const known = new Set(SOCIAL_SECTIONS.map((s) => s.key));
		return [
			...SOCIAL_SECTIONS.map((s) => ({
				key: s.key,
				label: s.label,
				rows: s.keys.flatMap((k) => mine.filter((w) => w.id === `social-${k}`))
			})),
			{
				...SOCIAL_MORE,
				rows: mine.filter((w) => !known.has(w.section) || w.section === SOCIAL_MORE.key)
			}
		].filter((g) => g.rows.length > 0);
	}
	const label = kind === 'pages' ? 'Public pages' : kind === 'jobs' ? 'Job wording' : 'Brand kit';
	return mine.length ? [{ key: kind, label, rows: mine }] : [];
}

/** The views a person's "Show" menu holds, each with how many rows it has. */
export function showOptions(
	everything: readonly ListGroup<ShownRow>[],
	words: readonly WordRow[]
): { value: ShowKey; label: string; count: number }[] {
	const total = (gs: readonly ListGroup<ShownRow>[]) => gs.reduce((n, g) => n + g.rows.length, 0);
	const out: { value: ShowKey; label: string; count: number }[] = [
		{ value: 'all', label: SHOW_WORDS.all, count: total(everything) }
	];
	for (const k of SHOW_ORDER) {
		const n = WORD_KINDS.includes(k as WordKind)
			? words.filter((w) => w.kind === k).length
			: (everything.find((g) => g.key === k)?.rows.length ?? 0);
		if (n > 0) out.push({ value: k, label: SHOW_WORDS[k], count: n });
	}
	return out;
}
