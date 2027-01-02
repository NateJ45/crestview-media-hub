// What the page editor (/admin/pages/<slug>) does to a page's blocks, as pure functions so
// the screen and the tests share them: a new section with today's empty fields, moving and
// removing, a row's first words, every picture a page uses, and validatePageMeta's problems
// turned into plain words next to the field they belong to. DESIGN.md "Page editor".
import { jobName } from '#lib/catalog.js';
import { serviceName } from '#lib/catalog.js';
import { BAND_JOB_WORDS, isBandJob } from '#lib/band-jobs.js';
import { asRead } from '#lib/editor/find-words.js';
import { inlinePlain } from './inline';
import { BLOCKS, type Field } from './registry';
import type { Block, BlockType, PageMeta } from './types';

type Obj = Record<string, unknown>;

/** The empty value a field starts with in a new section or list item. */
export function emptyValue(f: Field): unknown {
	switch (f.kind) {
		case 'text':
		case 'longtext':
		case 'inline':
			return '';
		case 'lines':
		case 'links':
		case 'items':
			return [];
		case 'link':
			return f.optional ? null : { label: '', href: '' };
		case 'photo':
		case 'video':
			return null;
		case 'media':
			return f.leaveOut ? undefined : '';
		case 'number':
			return undefined;
		case 'select':
			return f.optional ? undefined : f.options?.[0];
	}
}

/** A new list item with every sub-field empty. */
export function emptyItem(fields: Field[]): Obj {
	const out: Obj = {};
	for (const f of fields) {
		const v = emptyValue(f);
		if (v !== undefined) out[f.name] = v;
	}
	return out;
}

/** The first free id like "text-2" for a new section of this type. */
export function newBlockId(type: BlockType, taken: Iterable<string>): string {
	const used = new Set(taken);
	for (let n = 1; ; n++) if (!used.has(`${type}-${n}`)) return `${type}-${n}`;
}

/** A new section of this type with today's empty fields. */
export function emptyBlock(type: BlockType, taken: Iterable<string>): Block {
	return { id: newBlockId(type, taken), type, ...emptyItem(BLOCKS[type].fields) } as Block;
}

/**
 * "Edit these words" on a live page, when the words are kept in an editor of their own (a job's, in
 * Job wording): that editor's address, else null. `meta` is the page as visitors read it.
 */
export function wordsHome(meta: PageMeta, section: string, words: string): string | null {
	const want = asRead(words);
	const block = meta.blocks.find((b) => b.id === section);
	if (!block || !want) return null;
	for (const f of BLOCKS[block.type].fields) {
		const list = (block as unknown as Record<string, unknown>)[f.name];
		if (!f.home || !Array.isArray(list)) continue;
		const kept = (f.of ?? []).filter((x) => x.elsewhere);
		const item = (list as Record<string, unknown>[]).find((it) =>
			kept.some((x) => asRead(String(it[x.name] ?? '')).includes(want))
		);
		if (item) return f.home.href + String(item[f.home.by]);
	}
	return null;
}

/** The list with item `i` moved by `by` places (unchanged at either end). */
export function moved<T>(list: readonly T[], i: number, by: -1 | 1): T[] {
	const j = i + by;
	if (i < 0 || i >= list.length || j < 0 || j >= list.length) return [...list];
	const out = [...list];
	[out[i], out[j]] = [out[j], out[i]];
	return out;
}

/** The list with `item` put in after place `i` (-1 = at the start; past the end = at the end). */
export function insertedAfter<T>(list: readonly T[], i: number, item: T): T[] {
	const at = Math.max(0, Math.min(list.length, i + 1));
	return [...list.slice(0, at), item, ...list.slice(at)];
}

const WORD_KINDS = new Set(['text', 'longtext', 'inline']);

function firstWordsOf(obj: Obj, fields: Field[]): string {
	for (const f of fields) {
		const v = obj[f.name];
		if (WORD_KINDS.has(f.kind) && typeof v === 'string' && v.trim() && !f.address)
			return f.kind === 'inline' ? inlinePlain(v) : v;
	}
	for (const f of fields) {
		const v = obj[f.name];
		if (f.kind === 'items' && Array.isArray(v) && v[0] && typeof v[0] === 'object') {
			const w = firstWordsOf(v[0] as Obj, f.of ?? []);
			if (w) return w;
		}
	}
	return '';
}

/** The first words of a section, for its row in the list (about 70 letters at most). */
export function firstWords(block: Block, max = 70): string {
	const spec = BLOCKS[block.type];
	const words = firstWordsOf(block as unknown as Obj, spec?.fields ?? [])
		.replace(/\s+/g, ' ')
		.trim();
	return words.length > max ? `${words.slice(0, max - 1).trimEnd()}…` : words;
}

/** A section by its own heading, as the page shows it, else its first words: how a leader knows it. */
export function sectionName(block: Block): string {
	const title = (block as unknown as Obj).title;
	return typeof title === 'string' && title.trim() ? title.trim() : firstWords(block, 40);
}

/** Every picture a page names (SEO share picture included), with where it sits. */
export function photoRefs(meta: PageMeta): { at: string; ref: string }[] {
	const out: { at: string; ref: string }[] = [];
	const walk = (obj: Obj, fields: Field[], at: string) => {
		for (const f of fields) {
			const v = obj[f.name];
			if (f.kind === 'photo' && typeof v === 'string') out.push({ at: `${at}${f.name}`, ref: v });
			if (f.kind === 'items' && Array.isArray(v))
				v.forEach((item, i) => {
					if (item && typeof item === 'object')
						walk(item as Obj, f.of ?? [], `${at}${f.name}[${i}].`);
				});
		}
	};
	if (meta.seo?.image) out.push({ at: 'seo.image', ref: meta.seo.image });
	meta.blocks.forEach((b, i) =>
		walk(b as unknown as Obj, BLOCKS[b.type]?.fields ?? [], `blocks[${i}].`)
	);
	return out;
}

/** Every video a page names (the reel hero), with where it sits. Kept apart from photoRefs. */
export function videoRefs(meta: PageMeta): { at: string; ref: string }[] {
	const out: { at: string; ref: string }[] = [];
	meta.blocks.forEach((b, i) => {
		const o = b as unknown as Obj;
		for (const f of BLOCKS[b.type]?.fields ?? [])
			if (f.kind === 'video' && typeof o[f.name] === 'string')
				out.push({ at: `blocks[${i}].${f.name}`, ref: o[f.name] as string });
	});
	return out;
}

/**
 * Every photo-or-video ref a page names (the moments showcase), with where it sits. A ref may
 * be a library photo or a library video, so it is checked against both lists, and the page
 * loader resolves it both ways (a photo resolves as a photo, a video as a video).
 */
export function mediaRefs(meta: PageMeta): { at: string; ref: string }[] {
	const out: { at: string; ref: string }[] = [];
	const walk = (obj: Obj, fields: Field[], at: string) => {
		for (const f of fields) {
			const v = obj[f.name];
			if (f.kind === 'media' && typeof v === 'string' && v)
				out.push({ at: `${at}${f.name}`, ref: v });
			if (f.kind === 'items' && Array.isArray(v))
				v.forEach((item, i) => {
					if (item && typeof item === 'object')
						walk(item as Obj, f.of ?? [], `${at}${f.name}[${i}].`);
				});
		}
	};
	meta.blocks.forEach((b, i) =>
		walk(b as unknown as Obj, BLOCKS[b.type]?.fields ?? [], `blocks[${i}].`)
	);
	return out;
}

/** One problem for the screen: which section (or the SEO card) and field, in plain words. */
export type FieldProblem = {
	/** The section's place in the list, or null for the SEO card and the page as a whole. */
	block: number | null;
	/** The field inside the section, e.g. "title" or "items[0].link"; "" for the whole section. */
	field: string;
	message: string;
};

export const ADDRESS_HELP =
	'An address starts with / for a page on this site, https:// for another website, or mailto: for an email.';

function plainWords(raw: string): string {
	const m = raw.match(/^"(.*)" should link to /);
	if (m) return `The link to "${m[1]}" will not work. ${ADDRESS_HELP}`;
	if (raw.startsWith('should link to ')) return `That address will not work. ${ADDRESS_HELP}`;
	if (raw === 'should be words') return 'Write some words here.';
	if (raw.startsWith('should be a link')) return 'Give the link its words and its address.';
	if (raw.startsWith('keep it to ')) return `K${raw.slice(1)}: it is too long.`;
	if (raw.startsWith('at most ')) return 'There are too many here. Remove some.';
	if (raw.startsWith('should be media:<id> of a photo'))
		return 'Give the id of a ready photo or video, like media:moment-01.';
	if (raw.startsWith('should be a whole number')) return 'Use a whole number in the range shown.';
	if (raw.startsWith('should be media:')) return 'Pick a picture from the list, or no picture.';
	if (raw.startsWith('should be one of')) return 'Pick one of the choices.';
	return `This does not look right (${raw}). Reload the page and try again.`;
}

/** validatePageMeta's problems, placed next to their field and put in plain words. */
export function fieldProblems(problems: string[]): FieldProblem[] {
	return problems.map((p) => {
		const block = p.match(/^blocks\[(\d+)\](?: \(\w+\))?\.?(.*?): (.*)$/);
		if (block) return { block: Number(block[1]), field: block[2], message: plainWords(block[3]) };
		const seo = p.match(/^seo\.(\w+): (.*)$/);
		if (seo)
			return {
				block: null,
				field: `seo.${seo[1]}`,
				message: seo[1] === 'title' ? 'Give the page a title.' : plainWords(seo[2])
			};
		return { block: null, field: '', message: plainWords(p) };
	});
}

/** Plain words for the fixed choices in the registry's select fields. */
export const CHOICE_WORDS: Record<string, string> = {
	photo: 'Big photo',
	page: 'Plain header',
	reel: 'Video with giant words',
	film: 'Full-screen film',
	plate: 'Plate beside the words',
	cover: 'Picture across the page, words on a dark side',
	wanted: 'Wanted',
	first: 'The earlier service',
	second: 'The later service',
	teams: 'Three team names',
	none: 'None',
	card: 'Boxed card',
	line: 'One quiet line',
	closing: 'Dark closing form',
	fan: 'Fanned cards',
	show: 'Show it',
	hide: 'Leave it out',
	cards: 'A row of cards',
	tabs: 'Tabs, one per job',
	onAir: 'On air card',
	story: 'Picture beside the words',
	carousel: 'Big names, one job at a time',
	stage: 'Phone beside a list',
	stack: 'Panels that stack as you scroll',
	day: 'A morning, hour by hour',
	band: 'Lead and two',
	strip: 'Swipe strip',
	gallery: 'Rows that slide as you scroll',
	open: 'In full',
	folded: 'Behind one row, closed',
	browse: 'A row with its picture',
	process: 'Steps beside a sticky heading',
	path: 'Learning path',
	lesson: 'A lesson',
	badges: 'Badges',
	thisSunday: 'This Sunday',
	tint: 'Tinted card',
	timeline: 'Timeline of the week',
	accordion: 'Open one at a time',
	facts: 'A row of facts',
	primary: 'Filled button',
	secondary: 'Outlined button',
	normal: 'Normal',
	extra: 'Extra room',
	home: 'Home page style',
	starters: 'Good first videos',
	startHere: 'Start here',
	index: 'Lesson index (numbered, by job)',
	byJob: 'By job',
	general: 'General',
	get sound() {
		return jobName('sound');
	},
	get pp() {
		return jobName('pro');
	},
	stream: 'Live stream',
	get cam() {
		return jobName('camera');
	},
	get video() {
		return jobName('video');
	},
	team: 'The whole team',
	get svcC() {
		return `Blue (the ${serviceName('Contemporary')} colour)`;
	},
	's-3 m-6': 'A quarter of the width',
	's-4 m-6': 'A third of the width',
	's-5 m-12': 'Just under half',
	's-7 m-12': 'Just over half',
	's-12 m-12': 'The whole width',
	trained: 'Trainings complete (live)',
	learning: 'Trainings under way (live)',
	jobs: 'Jobs to try',
	teamCount: 'Teams',
	coordinators: 'The AV leaders',
	creativeLeads: 'The Creative team leads',
	worshipLeads: 'The worship leaders'
};

/** Words for the choices of one field, where the value alone would be a code word. */
const FIELD_WORDS: Record<string, Record<string, string>> = {
	variant: {
		faq: 'Questions and answers',
		fly: 'Cards that fly in past a statement',
		creative: 'The Creative team’s guides'
	},
	team: {
		all: 'Every team: they pick one first',
		av: 'AV',
		creative: 'Creative',
		worship: 'Worship'
	},
	size: { wide: 'Wide', tall: 'Tall' },
	screen: {
		sundays: 'Your Sundays',
		cover: 'Can’t make it',
		live: 'Live Sunday',
		help: 'Something’s wrong?',
		practice: 'Practice',
		welcome: 'Your first Sunday'
	}
};

/** A job key that is also a Style word (photo): the job reads "Photo" everywhere but in a Style select. */
export const choiceWords = (v: string, field = '') =>
	FIELD_WORDS[field]?.[v] ??
	(v === 'photo' && field !== 'variant' ? jobName('photo') : undefined) ??
	(field === 'job' && isBandJob(v) ? BAND_JOB_WORDS[v] : undefined) ??
	CHOICE_WORDS[v] ??
	v;

/** What the shared editor offers in an inline field: only what InlineText draws. */
export const INLINE_BLOCKS = ['bold', 'italic', 'link', 'undo', 'redo'] as const;
