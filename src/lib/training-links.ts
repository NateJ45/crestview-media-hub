// Training links edited in the hub (docs/CONTENT-PLAN.md phase 2, item 1). Four lists, one
// `documents` row each (kind `links`, slug below, the whole list in `meta.items`):
//   guides       the Learn guides            (content/learn.ts `guides`)
//   creative     the Creative team lessons   (content/learn.ts `creativeGuides`)
//   brush-up     "Brush up" beside checklists (content/brush-up.ts `BRUSH_UP`)
//   churchfront  the Churchfront picks       (content/churchfront.ts `CHURCHFRONT.picks`)
// The code lists stay as the defaults: a list with no published document, or an invalid or
// empty one, reads the code copy, so no screen is ever emptied. Pure: no server imports.
// Links go out only; nothing is re-hosted (see the header of content/learn.ts).
import {
	assignIds,
	isSafeLink,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';
import { BRUSH_UP, type BrushUp } from '#lib/content/brush-up.js';
import { CHURCHFRONT } from '#lib/content/churchfront.js';
import { jobs, type JobKey } from '#lib/content/hub.js';
import {
	creativeGuides,
	guides as defaultGuides,
	type CreativeGroup,
	type Guide,
	type GuideJob
} from '#lib/content/learn.js';

export const LINKS_KIND = 'links';
export const MAX_LINK_ITEMS = 120;

export type LinkListKey = 'guides' | 'creative' | 'brush-up' | 'churchfront';

/** An item as the editor holds it: flat, strings and ticks only, with a permanent id. */
export type LinkItem = ListItem & Record<string, string | boolean | undefined>;

export type ChurchfrontPick = { title: string; href: string; fits: string; why: string };

/** Everything the screens read, resolved (published over defaults). */
export type TrainingLinks = {
	guides: Guide[];
	creative: CreativeGroup[];
	brushUp: Record<string, BrushUp[]>;
	churchfront: ChurchfrontPick[];
};

const SOURCES = ['Churchfront', 'Renewed Vision', 'Subsplash', 'Plugged-in AV'] as const;
const KINDS = ['Video', 'Course', 'Article', 'Help pages'] as const;
const opts = (xs: readonly string[]) => xs.map((x) => ({ value: x, label: x }));
const GUIDE_JOBS: { key: GuideJob; label: string }[] = [
	...jobs.map((j) => ({ key: j.key as GuideJob, label: j.name })),
	{ key: 'general', label: 'The whole room' }
];
const ROLES = ['Camera', 'Sound', 'ProPresenter', 'Stream'] as const;

export type LinkListDef = {
	key: LinkListKey;
	slug: string;
	title: string;
	/** One plain line for the list of lists. */
	hint: string;
	/** Where people see it. */
	where: string;
	fields: ListField[];
	itemLabel: (it: LinkItem) => string;
};

const title: ListField = { key: 'title', label: 'Title', type: 'text', required: true, max: 120 };
const href = (hint: string): ListField => ({
	key: 'href',
	label: 'Link',
	type: 'url',
	required: true,
	max: 400,
	hint
});

export const LINK_LISTS: LinkListDef[] = [
	{
		key: 'guides',
		slug: 'learn-guides',
		title: 'Learn guides',
		hint: 'Free videos and courses for each job, on the Learn page and the job pages.',
		where: 'Learn, and each job on the public pages',
		fields: [
			title,
			href('Where it opens. Pick a page that is free to watch or read.'),
			{ key: 'source', label: 'From', type: 'select', required: true, options: opts(SOURCES) },
			{ key: 'kind', label: 'What it is', type: 'select', required: true, options: opts(KINDS) },
			{
				key: 'minutes',
				label: 'Minutes',
				type: 'text',
				max: 4,
				hint: 'Roughly how long it takes. Leave empty if you do not know.'
			},
			{
				key: 'account',
				label: 'Needs a free account with the source',
				type: 'checkbox'
			},
			{
				key: 'level',
				label: 'Where it sits',
				type: 'select',
				required: true,
				options: [
					{ value: 'start', label: 'Start here' },
					{ value: 'next', label: 'Next step' }
				],
				hint: 'Start here is the one free video a new person sees first for a job.'
			},
			...GUIDE_JOBS.map((j): ListField => ({
				key: `job_${j.key}`,
				label: `For ${j.label}`,
				type: 'checkbox'
			})),
			{
				key: 'ours',
				label: 'About our own gear',
				type: 'checkbox',
				hint: 'Shown first after the start-here video.'
			},
			{
				key: 'blurb',
				label: 'What you get from it',
				type: 'textarea',
				required: true,
				max: 300,
				hint: 'One or two plain sentences in your own words.'
			}
		],
		itemLabel: (it) => String(it.title || 'New guide')
	},
	{
		key: 'creative',
		slug: 'learn-creative',
		title: 'Creative team lessons',
		hint: 'Free photo and video lessons, grouped, on the Learn page.',
		where: 'Learn, Creative team section',
		fields: [
			{
				key: 'group',
				label: 'Group',
				type: 'text',
				required: true,
				max: 60,
				hint: 'Items with the same group name sit together, in the order they first appear.'
			},
			title,
			href('Where it opens.'),
			{
				key: 'note',
				label: 'One line about it',
				type: 'text',
				required: true,
				max: 160,
				hint: 'For example "Free signup. A full course from a large church team."'
			}
		],
		itemLabel: (it) => String(it.title || 'New lesson')
	},
	{
		key: 'brush-up',
		slug: 'brush-up',
		title: 'Brush up before Sunday',
		hint: 'One to three short trainings beside each job checklist.',
		where: 'Beside each checklist on the service page',
		fields: [
			{ key: 'role', label: 'Job', type: 'select', required: true, options: opts(ROLES) },
			title,
			href('Where it opens.'),
			{
				key: 'minutes',
				label: 'Minutes',
				type: 'text',
				required: true,
				max: 4,
				hint: 'Whole minutes, so people can fit it in before Sunday.'
			},
			{
				key: 'kind',
				label: 'What it is',
				type: 'select',
				required: true,
				options: [
					{ value: 'video', label: 'Video (no account)' },
					{ value: 'course', label: 'Course (free Churchfront account)' }
				]
			}
		],
		itemLabel: (it) => String(it.title || 'New link')
	},
	{
		key: 'churchfront',
		slug: 'churchfront',
		title: 'Churchfront picks',
		hint: 'The Churchfront courses we suggest, in order.',
		where: 'Academy Library, Churchfront',
		fields: [
			title,
			href('The course page.'),
			{
				key: 'fits',
				label: 'Who it suits',
				type: 'text',
				required: true,
				max: 60,
				hint: 'For example "Sound" or "Camera and Stream".'
			},
			{
				key: 'why',
				label: 'Why we suggest it',
				type: 'textarea',
				required: true,
				max: 300,
				hint: 'One or two plain sentences in your own words.'
			}
		],
		itemLabel: (it) => String(it.title || 'New pick')
	}
];

export function linkList(key: string): LinkListDef | undefined {
	return LINK_LISTS.find((l) => l.key === key);
}

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const num = (v: string): number | null => {
	const n = Number(v);
	return v && Number.isInteger(n) && n >= 0 && n < 10000 ? n : null;
};

// ---------- code defaults, as editor items (ids are fixed so a first save keeps them) ----------

export function defaultItems(key: LinkListKey): LinkItem[] {
	const id = (i: number) => `${key}-${i + 1}`;
	if (key === 'guides')
		return defaultGuides.map((g, i) => ({
			id: id(i),
			title: g.title,
			href: g.href,
			source: g.source,
			kind: g.kind,
			minutes: g.minutes === null ? '' : String(g.minutes),
			account: g.account,
			level: g.level,
			...Object.fromEntries(GUIDE_JOBS.map((j) => [`job_${j.key}`, g.jobs.includes(j.key)])),
			ours: Boolean(g.ours),
			blurb: g.blurb
		}));
	if (key === 'creative')
		return creativeGuides
			.flatMap((grp) => grp.items.map((it) => ({ group: grp.title, ...it })))
			.map((it, i) => ({
				id: id(i),
				group: it.group,
				title: it.title,
				href: it.href,
				note: it.note
			}));
	if (key === 'brush-up')
		return Object.entries(BRUSH_UP)
			.flatMap(([role, list]) => list.map((b) => ({ role, ...b })))
			.map((b, i) => ({
				id: id(i),
				role: b.role,
				title: b.title,
				href: b.href,
				minutes: String(b.minutes),
				kind: b.kind
			}));
	return CHURCHFRONT.picks.map((p, i) => ({
		id: id(i),
		title: p.title,
		href: p.href,
		fits: p.fits,
		why: p.why
	}));
}

// ---------- editor items to what the screens use ----------

const live = (items: LinkItem[]) => items.filter((i) => !i.archived);

export function guidesOf(items: LinkItem[]): Guide[] {
	return live(items).map((i) => ({
		title: str(i.title),
		href: str(i.href),
		source: str(i.source) as Guide['source'],
		kind: str(i.kind) as Guide['kind'],
		minutes: num(str(i.minutes)),
		account: i.account === true,
		level: str(i.level) === 'start' ? 'start' : 'next',
		jobs: GUIDE_JOBS.filter((j) => i[`job_${j.key}`] === true).map((j) => j.key),
		blurb: str(i.blurb),
		...(i.ours === true ? { ours: true } : {})
	}));
}

export function creativeOf(items: LinkItem[]): CreativeGroup[] {
	const out: CreativeGroup[] = [];
	for (const i of live(items)) {
		const name = str(i.group);
		let g = out.find((x) => x.title === name);
		if (!g) out.push((g = { title: name, items: [] }));
		g.items.push({ title: str(i.title), href: str(i.href), note: str(i.note) });
	}
	return out;
}

export function brushUpOf(items: LinkItem[]): Record<string, BrushUp[]> {
	const out: Record<string, BrushUp[]> = {};
	for (const i of live(items))
		(out[str(i.role)] ??= []).push({
			title: str(i.title),
			href: str(i.href),
			minutes: num(str(i.minutes)) ?? 0,
			kind: str(i.kind) === 'course' ? 'course' : 'video'
		});
	return out;
}

export function churchfrontOf(items: LinkItem[]): ChurchfrontPick[] {
	return live(items).map((i) => ({
		title: str(i.title),
		href: str(i.href),
		fits: str(i.fits),
		why: str(i.why)
	}));
}

function convert(key: LinkListKey, items: LinkItem[]) {
	if (key === 'guides') return guidesOf(items);
	if (key === 'creative') return creativeOf(items);
	if (key === 'brush-up') return brushUpOf(items);
	return churchfrontOf(items);
}

// ---------- reading and checking a stored list ----------

/** Extra rules beyond the field checks: a guide needs a job, minutes are whole numbers. */
function extraProblems(key: LinkListKey, items: LinkItem[]): ListProblems {
	const out: ListProblems = {};
	const add = (id: string, field: string, msg: string) => ((out[id] ??= {})[field] = msg);
	for (const i of live(items)) {
		if (key === 'guides') {
			if (!GUIDE_JOBS.some((j) => i[`job_${j.key}`] === true))
				add(i.id, 'job_sound', 'Tick at least one job (or "The whole room") this is for.');
			if (str(i.minutes) && num(str(i.minutes)) === null)
				add(i.id, 'minutes', 'Minutes should be a whole number, or empty.');
		}
		if (key === 'brush-up' && num(str(i.minutes)) === null)
			add(i.id, 'minutes', 'Minutes should be a whole number.');
	}
	return out;
}

/** Keeps only the known keys, trims text, gives every item a permanent id. */
export function cleanItems(key: LinkListKey, raw: unknown): LinkItem[] {
	const def = linkList(key);
	if (!def || !Array.isArray(raw)) return [];
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, MAX_LINK_ITEMS)
		.map((r) => {
			const it: LinkItem = { id: str(r.id) || '' };
			for (const f of def.fields)
				it[f.key] = f.type === 'checkbox' ? r[f.key] === true : str(r[f.key]);
			if (r.archived === true) it.archived = true;
			return it;
		});
	const withIds = assignIds(cleaned);
	// Ids must be unique: a repeat gets a fresh one rather than clobbering the first.
	const seen = new Set<string>();
	return withIds.map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `${key}-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type LinkCheck =
	{ ok: true; items: LinkItem[] } | { ok: false; problems: ListProblems; message: string };

/** Server-side check before a save. Needs at least one live item. */
export function validateLinkItems(key: LinkListKey, raw: unknown): LinkCheck {
	const def = linkList(key);
	if (!def) return { ok: false, problems: {}, message: 'That list does not exist.' };
	const items = cleanItems(key, raw);
	if (!live(items).length)
		return {
			ok: false,
			problems: {},
			message: 'Keep at least one item in the list. Archive the rest instead of all of them.'
		};
	const problems = validateItems(items, def.fields);
	for (const [id, byKey] of Object.entries(extraProblems(key, items)))
		problems[id] = { ...problems[id], ...byKey };
	// isSafeLink is part of the url field check; this keeps the guard obvious for a reader.
	for (const i of live(items))
		if (!isSafeLink(str(i.href))) (problems[i.id] ??= {}).href ??= 'Check the link.';
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** The items stored in a document's meta, or null when it is missing or does not pass. */
export function readLinkItems(key: LinkListKey, meta: unknown): LinkItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	const r = validateLinkItems(key, raw);
	return r.ok ? r.items : null;
}

/** Published metas (by list key) over the code defaults. Never empty, never throws. */
export function resolveLinks(metas: Partial<Record<LinkListKey, unknown>>): TrainingLinks {
	const pick = <K extends LinkListKey>(key: K) =>
		convert(key, readLinkItems(key, metas[key]) ?? defaultItems(key));
	return {
		guides: pick('guides') as Guide[],
		creative: pick('creative') as CreativeGroup[],
		brushUp: pick('brush-up') as Record<string, BrushUp[]>,
		churchfront: pick('churchfront') as ChurchfrontPick[]
	};
}

/** The code defaults on their own (fixture mode, tests, a database error). */
export const DEFAULT_LINKS: TrainingLinks = resolveLinks({});

/** JobKey re-exported so callers do not reach into hub.ts for it. */
export type { JobKey };
