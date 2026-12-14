// Shot spots: the Creative team's "shots" map of a room (docs/CREATIVE-TOOLS-PLAN.md part 1).
// Pure, no bindings. The map itself is a booth map of kind 'shots' (gear_maps, saved whole by
// saveMap); each box on it is a spot or a keep-clear area, and what makes it one lives here and in
// `shot_spots` (migration 0149), keyed by the box id. A spot names a place and what works there,
// never a person; a keep-clear area names a place and a reason, never who must not appear.
import { jobName } from '#lib/catalog.js';
import { GRID, MAP_LIMITS, snap, type MapBox, type MapInput } from './gear-map.js';
import { newPartId } from './gear-map.js';

export const SPOT_TYPES = ['spot', 'keep-clear'] as const;
export type SpotType = (typeof SPOT_TYPES)[number];

export const SPOT_JOBS = ['photo', 'video', 'both'] as const;
export type SpotJob = (typeof SPOT_JOBS)[number];
export const SPOT_JOB_WORDS: Record<SpotJob, string> = {
	get photo() {
		return jobName('photo');
	},
	get video() {
		return jobName('video');
	},
	get both() {
		return `${jobName('photo')} and ${jobName('video').toLowerCase()}`;
	}
};

/** Kinds of service or event a spot suits ("Spots for..."). Ids are permanent. */
export const SPOT_TAGS = [
	'sunday',
	'baptism',
	'communion',
	'vbs',
	'christmas-eve',
	'concert'
] as const;
export type SpotTag = (typeof SPOT_TAGS)[number];
export const SPOT_TAG_WORDS: Record<SpotTag, string> = {
	sunday: 'Any Sunday',
	baptism: 'Baptism',
	communion: 'Communion',
	vbs: 'VBS',
	'christmas-eve': 'Christmas Eve',
	concert: 'Concert'
};

export const SPOT_LIMITS = { lens: 80, light: 120, note: 120, samples: 3 } as const;

/** Box sizes: a spot is a pin card, a keep-clear area is a larger hatched block. */
export const SPOT_BOX = { w: 280, h: 100 } as const;
export const KEEP_CLEAR_BOX = { w: 300, h: 200 } as const;
export const SHOTS_MAP_SIZE = { width: 1200, height: 800 } as const;

export interface SpotDetails {
	type: SpotType;
	job: SpotJob;
	/** Lens and settings that work here ("24-105 at 70, Tv 1/250"). */
	lens: string;
	/** Light notes ("window behind the font after 10"). */
	light: string;
	/** A spot's "keep clear" reminder, or a keep-clear area's reason. Places only. */
	note: string;
	/** Up to three library picture ids (no `media:` prefix); only public-ready ones are shown. */
	samples: string[];
	tags: SpotTag[];
}

export const defaultSpot = (type: SpotType = 'spot'): SpotDetails => ({
	type,
	job: 'both',
	lens: '',
	light: '',
	note: '',
	samples: [],
	tags: []
});

export type SpotProblems = Record<string, string>;

const oneLine = (v: unknown, max: number) =>
	String(v ?? '')
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max + 1);
const MEDIA_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** One spot's details as typed: trimmed, checked, or a sentence saying what to change. */
export function cleanSpot(
	raw: unknown
): { ok: true; spot: SpotDetails } | { ok: false; problem: string } {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const type = SPOT_TYPES.includes(r.type as SpotType) ? (r.type as SpotType) : null;
	if (!type) return { ok: false, problem: 'Say whether it is a spot or a keep-clear area.' };
	const job = SPOT_JOBS.includes(r.job as SpotJob) ? (r.job as SpotJob) : 'both';
	const lens = oneLine(r.lens, SPOT_LIMITS.lens);
	const light = oneLine(r.light, SPOT_LIMITS.light);
	const note = oneLine(r.note, SPOT_LIMITS.note);
	if (lens.length > SPOT_LIMITS.lens) return { ok: false, problem: 'Keep the lens line shorter.' };
	if (light.length > SPOT_LIMITS.light)
		return { ok: false, problem: 'Keep the light note shorter.' };
	if (note.length > SPOT_LIMITS.note) return { ok: false, problem: 'Keep the note shorter.' };
	if (type === 'keep-clear' && !note)
		return {
			ok: false,
			problem: 'Say why it is kept clear, naming the place ("communion route").'
		};
	const rawSamples = Array.isArray(r.samples) ? r.samples.map(String) : [];
	const samples = [...new Set(rawSamples.map((s) => s.replace(/^media:/, '')))];
	if (samples.length > SPOT_LIMITS.samples)
		return { ok: false, problem: `Up to ${SPOT_LIMITS.samples} sample pictures.` };
	if (samples.some((s) => !MEDIA_ID_RE.test(s)))
		return { ok: false, problem: 'One of the sample pictures is not in the library.' };
	const tags = [
		...new Set(
			(Array.isArray(r.tags) ? r.tags : []).filter((t): t is SpotTag =>
				SPOT_TAGS.includes(t as SpotTag)
			)
		)
	];
	// A keep-clear area carries a reason only: no camera settings, pictures or tags.
	return type === 'keep-clear'
		? { ok: true, spot: { ...defaultSpot('keep-clear'), note } }
		: { ok: true, spot: { type, job, lens, light, note, samples, tags } };
}

/**
 * The details for every box of a shots map. A box with no details is a plain spot. Problems are
 * keyed by box id; details for a box that is not on the map are dropped.
 */
export function cleanSpots(
	boxIds: string[],
	raw: unknown
): { ok: true; spots: Record<string, SpotDetails> } | { ok: false; problems: SpotProblems } {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	const spots: Record<string, SpotDetails> = {};
	const problems: SpotProblems = {};
	for (const id of boxIds) {
		if (r[id] === undefined) {
			spots[id] = defaultSpot();
			continue;
		}
		const c = cleanSpot(r[id]);
		if (c.ok) spots[id] = c.spot;
		else problems[id] = c.problem;
	}
	return Object.keys(problems).length ? { ok: false, problems } : { ok: true, spots };
}

/** A new spot or keep-clear area in the first free place on the map, snapped to the grid. */
export function addSpotBox(
	d: MapInput,
	type: SpotType,
	label: string,
	id = newPartId()
): { draft: MapInput; id: string } | null {
	if (d.boxes.length >= MAP_LIMITS.boxes) return null;
	const name = label.trim();
	if (!name) return null;
	const size = type === 'keep-clear' ? KEEP_CLEAR_BOX : SPOT_BOX;
	const free = freePlace(d, size.w, size.h);
	const box: MapBox = { id, gearId: '', label: name, ...free, ...size, status: 'installed' };
	return { draft: { ...d, boxes: [...d.boxes, box] }, id };
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function freePlace(d: MapInput, w: number, h: number): { x: number; y: number } {
	const hit = (b: MapBox, x: number, y: number) =>
		b.x < x + w + GRID && x < b.x + b.w + GRID && b.y < y + h + GRID && y < b.y + b.h + GRID;
	for (let y = GRID * 2; y + h <= d.height; y += GRID * 2)
		for (let x = GRID * 2; x + w <= d.width; x += GRID * 2)
			if (!d.boxes.some((b) => hit(b, x, y))) return { x, y };
	return { x: GRID, y: GRID };
}

/** Grow or shrink a box by grid steps in width and height, inside the map and the box limits. */
export function sizeBox(d: MapInput, id: string, dw: number, dh: number): MapInput {
	return {
		...d,
		boxes: d.boxes.map((b) =>
			b.id === id
				? {
						...b,
						w: clamp(
							snap(b.w + dw * GRID),
							MAP_LIMITS.minBox,
							Math.min(MAP_LIMITS.maxBox, d.width - b.x)
						),
						h: clamp(
							snap(b.h + dh * GRID),
							MAP_LIMITS.minBox,
							Math.min(MAP_LIMITS.maxBox, d.height - b.y)
						)
					}
				: b
		)
	};
}

/** Spots (never keep-clear areas) that suit a tag; with no tag, every spot. */
export function spotsFor(
	boxes: MapBox[],
	spots: Record<string, SpotDetails>,
	tag: SpotTag | '' = ''
): string[] {
	return boxes
		.filter((b) => {
			const s = spots[b.id] ?? defaultSpot();
			return s.type === 'spot' && (!tag || s.tags.includes(tag));
		})
		.map((b) => b.id);
}

/** Tags in use on a map, in the fixed order, for the "Spots for..." chips. */
export function tagsInUse(spots: Record<string, SpotDetails>): SpotTag[] {
	const used = new Set(Object.values(spots).flatMap((s) => s.tags));
	return SPOT_TAGS.filter((t) => used.has(t));
}

/** A spot as one sentence for the text version and screen readers. */
export function spotWords(name: string, s: SpotDetails): string {
	if (s.type === 'keep-clear') return `Keep clear: ${name}. ${s.note}`;
	return [
		`${name} (${SPOT_JOB_WORDS[s.job]})`,
		s.lens && `Lens and settings: ${s.lens}`,
		s.light && `Light: ${s.light}`,
		s.note && `Keep clear: ${s.note}`
	]
		.filter(Boolean)
		.join('. ');
}

export const spotsListHref = '/my/shoots/spots';
export const spotMapHref = (id: string, pick: string[] = []) =>
	`/my/shoots/spots/${id}${pick.length ? `?spots=${pick.join(',')}` : ''}`;
export const spotEditHref = (id: string) => `/admin/shoots/spots/${id}`;
