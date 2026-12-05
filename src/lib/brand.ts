// The brand kit (docs/REFERENCE.md "Brand kit"): six short lists, each one `documents` row of kind
// `brand-list`, edited at /admin/content/brand/<list> with ListEditor and read by everyone who
// makes graphics at /my/brand (`brand.read`). Pure: no server imports.
//
// The code defaults are the church's own colours and fonts (Nathan, 2026-12-05: the brand kit
// may live in this public repo), so the page is right before anyone edits it in the hub. The
// do and don't and voice lists are still general starting words. Logos and templates are files:
// they are uploaded in the hub and start empty here.
//
// Files (logos, templates, example pictures) are uploaded to the brand files shelf
// (`brand_files`, src/lib/server/brand-files.ts) and an item points at one by id. Fonts are
// links to where to get them: never a font file in the repo or the hub.
import {
	assignIds,
	validateItems,
	type ListField,
	type ListItem,
	type ListProblems
} from '#lib/components/content/list-editor.js';

export const BRAND_KIND = 'brand-list';
/** What the file picker offers. The server still checks the bytes. */
export const BRAND_ACCEPT = '.png,.jpg,.jpeg,.webp,.svg,.pdf,.zip,.docx,.pptx,.xlsx';
export const MAX_BRAND_ITEMS = 40;

export type BrandListKey = 'logos' | 'colours' | 'fonts' | 'templates' | 'examples' | 'voice';
export const BRAND_LIST_KEYS: readonly BrandListKey[] = [
	'logos',
	'colours',
	'fonts',
	'templates',
	'examples',
	'voice'
];

export type BrandItem = ListItem & Record<string, string | boolean | undefined>;

export type BrandListDef = {
	key: BrandListKey;
	slug: string;
	title: string;
	/** One plain line for the editor and the section on the kit page. */
	hint: string;
	/** Where in the kit it shows. */
	where: string;
	fields: ListField[];
};

/** One uploaded file as a picker offers it. */
export type BrandFileOption = { id: string; name: string };

const opts = (xs: readonly (readonly [string, string])[]) =>
	xs.map(([value, label]) => ({ value, label }));

export const LOGO_VARIANTS = [
	['light', 'For light backgrounds'],
	['dark', 'For dark backgrounds'],
	['mark', 'Mark only (small spaces)'],
	['other', 'Something else']
] as const;

export const EXAMPLE_KINDS = [
	['do', 'Do'],
	['dont', "Don't"]
] as const;

const fileField = (hint: string, required = false): ListField => ({
	key: 'file',
	label: 'File',
	hint,
	type: 'select',
	required,
	options: []
});

export const BRAND_LISTS: BrandListDef[] = [
	{
		key: 'logos',
		slug: 'brand-logos',
		title: 'Logos',
		hint: 'The church logo for light backgrounds, dark backgrounds and small spaces.',
		where: 'The Logos section of the brand kit.',
		fields: [
			{ key: 'name', label: 'Name', type: 'text', required: true, max: 80 },
			{
				key: 'variant',
				label: 'Use it on',
				type: 'select',
				required: true,
				options: opts(LOGO_VARIANTS).map((o) => ({ value: o.value, label: o.label }))
			},
			fileField('Upload it under "Files" first. PNG or SVG works best.', true),
			{
				key: 'note',
				label: 'Note',
				hint: 'Optional. For example "Keep clear space all round."',
				type: 'text',
				max: 160
			}
		]
	},
	{
		key: 'colours',
		slug: 'brand-colours',
		title: 'Colours',
		hint: 'Each colour with its hex code and when to use it.',
		where: 'The Colours section, each with a copy button.',
		fields: [
			{ key: 'name', label: 'Name', type: 'text', required: true, max: 60 },
			{
				key: 'hex',
				label: 'Hex code',
				hint: 'Six characters, for example #1F4E79.',
				type: 'text',
				required: true,
				max: 7
			},
			{ key: 'use', label: 'Use it for', type: 'text', max: 160 }
		]
	},
	{
		key: 'fonts',
		slug: 'brand-fonts',
		title: 'Fonts',
		hint: 'The typefaces, what each is for and where to get it. Links only: no font files here.',
		where: 'The Fonts section.',
		fields: [
			{ key: 'name', label: 'Font', type: 'text', required: true, max: 80 },
			{
				key: 'role',
				label: 'Used for',
				hint: 'For example "Headings" or "Body text".',
				type: 'text',
				max: 80
			},
			{
				key: 'url',
				label: 'Where to get it',
				hint: 'A link to the font page (https://...).',
				type: 'url',
				required: true,
				max: 300
			},
			{ key: 'note', label: 'Note', type: 'text', max: 160 }
		]
	},
	{
		key: 'templates',
		slug: 'brand-templates',
		title: 'Templates',
		hint: 'Files to start from, or a link to a shared design (Canva, Google Slides).',
		where: 'The Templates section.',
		fields: [
			{ key: 'name', label: 'Name', type: 'text', required: true, max: 80 },
			fileField('Upload it under "Files" first, or leave this empty and give a link below.'),
			{
				key: 'link',
				label: 'Or a link',
				hint: 'Optional. A shared design link (https://...).',
				type: 'url',
				max: 300
			},
			{
				key: 'note',
				label: 'Note',
				hint: 'Optional. Size, or when to use it.',
				type: 'text',
				max: 160
			}
		]
	},
	{
		key: 'examples',
		slug: 'brand-examples',
		title: 'Do and don’t',
		hint: 'Short examples of what works and what to avoid, with a picture if it helps.',
		where: 'The Do and don’t section.',
		fields: [
			{
				key: 'kind',
				label: 'Is it a do or a don’t?',
				type: 'select',
				required: true,
				options: opts(EXAMPLE_KINDS).map((o) => ({ value: o.value, label: o.label }))
			},
			{ key: 'title', label: 'Short line', type: 'text', required: true, max: 100 },
			{ key: 'text', label: 'Why', type: 'textarea', max: 300 },
			fileField('Optional picture. Never a picture of a person.')
		]
	},
	{
		key: 'voice',
		slug: 'brand-voice',
		title: 'Voice',
		hint: 'A few lines on how the church sounds when it writes.',
		where: 'The Voice section.',
		fields: [
			{ key: 'title', label: 'Short line', type: 'text', required: true, max: 100 },
			{ key: 'text', label: 'In a sentence or two', type: 'textarea', max: 300 }
		]
	}
];

export function brandList(key: string): BrandListDef | undefined {
	return BRAND_LISTS.find((l) => l.key === key);
}

export const isBrandKey = (k: string): k is BrandListKey =>
	BRAND_LIST_KEYS.includes(k as BrandListKey);

/** The fields of a list with the file picker filled from what has been uploaded. */
export function fieldsWithFiles(def: BrandListDef, files: readonly BrandFileOption[]): ListField[] {
	return def.fields.map((f) =>
		f.key === 'file'
			? {
					...f,
					options: [
						...(f.required ? [] : [{ value: '', label: 'None' }]),
						...files.map((x) => ({ value: x.id, label: x.name }))
					]
				}
			: f
	);
}

// ---- defaults: the church's colours and fonts; a published list in the hub wins ----

const DEFAULTS: Record<BrandListKey, readonly (readonly string[])[]> = {
	logos: [],
	colours: [
		['colour-navy', 'CPC Navy', '#032868', 'Headlines, panels and the logo on light backgrounds.'],
		['colour-light-blue', 'CPC Light Blue', '#1A95D3', 'Rings, stickers and other accents.'],
		['colour-web-blue', 'CPC Web Blue', '#1B7EAC', 'The blue for links and buttons on screens.'],
		['colour-cream', 'CPC Cream', '#FDF4ED', 'Soft backgrounds behind text.'],
		['colour-orange', 'CPC Orange', '#B35E28', 'The action bar only: one call to act per piece.'],
		['colour-white', 'White', '#FFFFFF', 'Text on navy or over a photo, and clear space.']
	],
	fonts: [
		[
			'font-heading',
			'Merriweather',
			'Headlines and lines about people',
			'https://fonts.google.com/specimen/Merriweather',
			'Free, from Google Fonts. Italic for emphasis.'
		],
		[
			'font-body',
			'Figtree',
			'Places, times, details and body text',
			'https://fonts.google.com/specimen/Figtree',
			'Free, from Google Fonts. No third typeface.'
		]
	],
	templates: [],
	examples: [
		[
			'example-do-1',
			'do',
			'Leave room around the logo',
			'Clear space keeps it readable at any size.'
		],
		[
			'example-do-2',
			'do',
			'Use two colours and one accent',
			'It keeps every graphic looking like the same church.'
		],
		[
			'example-dont-1',
			'dont',
			'Stretch or recolour the logo',
			'Use the light, dark or mark version instead.'
		],
		[
			'example-dont-2',
			'dont',
			'Put text over a busy photo',
			'Add a plain band or darken the picture first.'
		]
	],
	voice: [
		[
			'voice-1',
			'Warm and plain',
			'Write the way you would speak to someone at the door. Short words, short sentences.'
		],
		['voice-2', 'Welcome first', 'Say who it is for and what to expect before the details.'],
		[
			'voice-3',
			'No church jargon',
			'If a newcomer would stop to ask what it means, say it another way.'
		]
	]
};

const DEFAULT_KEYS: Record<BrandListKey, readonly string[]> = {
	logos: [],
	colours: ['name', 'hex', 'use'],
	fonts: ['name', 'role', 'url', 'note'],
	templates: [],
	examples: ['kind', 'title', 'text'],
	voice: ['title', 'text']
};

const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const live = (items: BrandItem[]) => items.filter((i) => !i.archived);

export function defaultItems(key: BrandListKey): BrandItem[] {
	const keys = DEFAULT_KEYS[key];
	return DEFAULTS[key].map((row) => {
		const it: BrandItem = { id: row[0] };
		keys.forEach((k, i) => (it[k] = row[i + 1] ?? ''));
		return it;
	});
}

/** `#abc` or `#aabbcc`, as typed with or without the hash; always returns `#AABBCC`, or ''. */
export function normaliseHex(v: string): string {
	const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
	if (!m) return '';
	const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
	return `#${h.toUpperCase()}`;
}

/** Black or white, whichever reads on this colour (for the swatch label). */
export function inkOn(hex: string): '#000000' | '#FFFFFF' {
	const h = normaliseHex(hex).slice(1);
	if (!h) return '#000000';
	const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
	const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	const lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
	return lum > 0.179 ? '#000000' : '#FFFFFF';
}

/** A brand file id: 32 lowercase hex characters, made by the server on upload. */
export const BRAND_FILE_RE = /^[0-9a-f]{32}$/;

/** Keeps only the list's known keys, trims text, gives every item a permanent id. */
export function cleanItems(key: BrandListKey, raw: unknown): BrandItem[] {
	const def = brandList(key);
	if (!def || !Array.isArray(raw)) return [];
	const keys = def.fields.map((f) => f.key);
	const cleaned = raw
		.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object')
		.slice(0, MAX_BRAND_ITEMS)
		.map((r) => {
			const it: BrandItem = { id: str(r.id) };
			for (const k of keys) it[k] = str(r[k]);
			if (key === 'colours' && it.hex) it.hex = normaliseHex(String(it.hex)) || String(it.hex);
			if (r.archived === true) it.archived = true;
			return it;
		});
	const seen = new Set<string>();
	return assignIds(cleaned).map((it) => {
		if (!seen.has(it.id)) return (seen.add(it.id), it);
		const id = `brand-${seen.size + 1}-${Math.random().toString(36).slice(2, 8)}`;
		seen.add(id);
		return { ...it, id };
	});
}

export type BrandCheck =
	{ ok: true; items: BrandItem[] } | { ok: false; problems: ListProblems; message: string };

/**
 * The server's check before a save. `files` are the uploaded file ids, so a stale or invented
 * id is refused. An empty list is allowed: the section then shows its built-in lines (or hides).
 */
export function validateBrandItems(
	key: BrandListKey,
	raw: unknown,
	files: readonly BrandFileOption[]
): BrandCheck {
	const def = brandList(key);
	if (!def || !Array.isArray(raw))
		return { ok: false, problems: {}, message: 'The list did not arrive. Try again.' };
	const items = cleanItems(key, raw);
	const problems = validateItems(items, fieldsWithFiles(def, files));
	for (const i of live(items)) {
		if (key === 'colours' && str(i.hex) && !normaliseHex(str(i.hex)))
			(problems[i.id] ??= {}).hex ??= 'Use a hex code such as #1F4E79.';
		if (key === 'templates' && !str(i.file) && !str(i.link))
			(problems[i.id] ??= {}).file ??= 'Pick a file or give a link.';
	}
	return Object.keys(problems).length
		? {
				ok: false,
				problems,
				message: 'Some of these need another look. The problems are beside the fields.'
			}
		: { ok: true, items };
}

/** A stored list, or null when it is missing or not valid. Files are not re-checked on read. */
export function readBrandItems(key: BrandListKey, meta: unknown): BrandItem[] | null {
	const raw = (meta as { items?: unknown } | null)?.items;
	if (!Array.isArray(raw) || !brandList(key)) return null;
	const items = cleanItems(key, raw);
	const problems = validateItems(
		items,
		(brandList(key) as BrandListDef).fields.map((f) =>
			f.key === 'file' ? { ...f, type: 'text' as const, required: f.required } : f
		)
	);
	return Object.keys(problems).length ? null : items;
}

export type BrandKit = Record<BrandListKey, BrandItem[]>;

/** What the kit page draws: each published list, else its default; live items only. */
export function readBrandKit(published: Partial<Record<BrandListKey, unknown>>): BrandKit {
	const out = {} as BrandKit;
	for (const key of BRAND_LIST_KEYS) {
		const items =
			(published[key] !== undefined && readBrandItems(key, published[key])) || defaultItems(key);
		out[key] = live(items);
	}
	return out;
}

export const DEFAULT_BRAND_KIT: BrandKit = readBrandKit({});

/** Is this item's file id a plausible one? (A page never links a file that is not a hex id.) */
export const fileIdOf = (it: BrandItem): string => {
	const f = str(it.file);
	return BRAND_FILE_RE.test(f) ? f : '';
};

/** Where a brand file is served from (signed in, `brand.read`). */
export const brandFileHref = (id: string, download = false) =>
	`/brand-file/${id}${download ? '?download' : ''}`;
