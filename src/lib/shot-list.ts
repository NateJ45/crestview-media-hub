// The shoot's shot list: its `brief` stays plain text, and this ONE pure function reads the
// conventions in it (docs/REFERENCE.md "Shoot board", docs/DESIGN.md "Shot lists"). No bindings,
// no DOM: the shoot sheet, the editor, the search indexers and the tests all read it here.
//
//   Fellowship 4:00:        a line ending in ":" is a section heading; a time in it is pulled out
//   Photo: Wide of the room a leading Photo:, Video:, Both: or Detail: (any case) tags the shot
//   ! Photo: The candles    a leading "!" marks a must-have
//   Choir (from the back)   words in brackets are a quiet note
//   - Welcome table         a leading "-", "*", a bullet or "1." is trimmed (old lists work)
//
// Each shot has a `key`: a short hash of its tag and words (not its notes), so a tick survives
// reordering and a changed note, and a reworded line starts unticked.

export type ShotTag = 'photo' | 'video' | 'both' | 'detail';
export const SHOT_TAGS: readonly ShotTag[] = ['photo', 'video', 'both', 'detail'];

/** The tag as written (and as the editor shows it). */
export const TAG_WORDS: Record<ShotTag, string> = {
	photo: 'Photo',
	video: 'Video',
	both: 'Both',
	detail: 'Detail'
};

/** A piece of a shot's words: plain, or a quiet note (the words inside brackets). */
export interface ShotPart {
	text: string;
	note: boolean;
}

export interface Shot {
	/** Stable across reordering; unique within one list. */
	key: string;
	tag: ShotTag | null;
	must: boolean;
	/** The words as written, brackets included, without the tag and the "!". */
	text: string;
	/** The same words cut into plain and note pieces, for drawing. */
	parts: ShotPart[];
}

export interface ShotTime {
	/** The time as written ("4:00", "5pm"), with a leading "Before" and the like when there was one. */
	label: string;
	/** Minutes after midnight. */
	minutes: number;
	/** "Before 4pm": the section holds until that time. */
	before: boolean;
}

export interface ShotSection {
	/** Position in the list. */
	index: number;
	/** The heading as written without its colon ("Fellowship 4:00"), or null before any heading. */
	heading: string | null;
	/** The heading without its time ("Fellowship"). */
	title: string;
	time: ShotTime | null;
	shots: Shot[];
}

// ---------- reading ----------

const BULLET = /^\s*(?:[-*•]\s+|\d+[.)]\s+)/;
const TAG = /^(photo|video|both|detail)\s*:\s*/i;

/** Plain and note pieces: "(...)" and "[...]" are notes. Unclosed brackets stay plain. */
export function splitNotes(text: string): ShotPart[] {
	const parts: ShotPart[] = [];
	const re = /\([^()]*\)|\[[^[\]]*\]/g;
	let at = 0;
	for (let m = re.exec(text); m; m = re.exec(text)) {
		if (m.index > at) parts.push({ text: text.slice(at, m.index), note: false });
		parts.push({ text: m[0], note: true });
		at = m.index + m[0].length;
	}
	if (at < text.length) parts.push({ text: text.slice(at), note: false });
	return parts;
}

/** Lower case words and digits only, for the key and for matching. */
const normal = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, ' ')
		.trim();

function hash(s: string): string {
	let h = 0x811c9dc5;
	for (let i = 0; i < s.length; i++) {
		h ^= s.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0).toString(36).padStart(6, '0');
}

/** The key a shot with this tag and words has (before a repeat gets "-2"). */
export const shotKey = (tag: ShotTag | null, text: string) =>
	hash(
		`${tag ?? ''}|${normal(
			splitNotes(text)
				.filter((p) => !p.note)
				.map((p) => p.text)
				.join(' ')
		)}`
	);

/** "4:00", "5pm", "5:30 PM", "12 noon" style times. */
const TIME_RE = /(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s?m\.?(?![a-z])|(\d{1,2}):(\d{2})/i;
const LEAD_IN = /\b(before|until|by|at|from|after|around|about)\s*$/i;

/**
 * A heading's time. With "am" or "pm" it is taken as written. Without, a church event runs in the
 * day: 8 to 11 is the morning, 12 and 1 to 7 the afternoon or evening.
 */
export function headingTime(heading: string): { time: ShotTime; title: string } | null {
	const m = TIME_RE.exec(heading);
	if (!m) return null;
	let h: number;
	let min: number;
	let suffix = '';
	if (m[1] !== undefined) {
		h = Number(m[1]);
		min = m[2] ? Number(m[2]) : 0;
		suffix = m[3].toLowerCase();
	} else {
		h = Number(m[4]);
		min = Number(m[5]);
	}
	if (h > 23 || min > 59) return null;
	if (suffix) {
		if (h > 12 || h === 0) return null;
		h = (h % 12) + (suffix === 'p' ? 12 : 0);
	} else if (h >= 1 && h <= 7) h += 12;
	const before = heading.slice(0, m.index);
	const lead = LEAD_IN.exec(before);
	const title = (lead ? before.slice(0, lead.index) : before).concat(
		heading.slice(m.index + m[0].length)
	);
	return {
		time: {
			label: `${lead ? `${lead[0].trim().replace(/^./, (c) => c.toUpperCase())} ` : ''}${m[0].trim()}`,
			minutes: h * 60 + min,
			before: !!lead && /^(before|until|by)$/i.test(lead[1])
		},
		title: title.replace(/\s+/g, ' ').replace(/^[\s,;:–—-]+|[\s,;:–—-]+$/g, '')
	};
}

function readShot(line: string): Shot | null {
	let rest = line.replace(BULLET, '').trim();
	let must = false;
	let tag: ShotTag | null = null;
	const bang = () => {
		const m = /^!+\s*/.exec(rest);
		if (m) {
			must = true;
			rest = rest.slice(m[0].length);
		}
	};
	bang();
	const t = TAG.exec(rest);
	if (t && rest.slice(t[0].length).trim()) {
		tag = t[1].toLowerCase() as ShotTag;
		rest = rest.slice(t[0].length);
		bang();
	}
	const text = rest.trim();
	if (!text) return null;
	return { key: '', tag, must, text, parts: splitNotes(text) };
}

/** Is this line (bullet trimmed) a section heading? Returns its words without the colon. */
function readHeading(line: string): string | null {
	const t = line.replace(BULLET, '').trim();
	if (!t.endsWith(':')) return null;
	const words = t.slice(0, -1).trim();
	if (!words) return null;
	const tagged = TAG.exec(`${words}: `.replace(/\s+$/, ' '));
	if (tagged && words.length > tagged[0].trim().length) return null; // "Photo: wide:" is a shot
	return words;
}

/**
 * The brief as sections of shots. Shots before any heading make a first section with no heading.
 * Blank lines are ignored, and so are sections with nothing in them... except a heading with no
 * shots yet, which is kept (the editor shows it while someone types).
 */
export function parseShotList(brief: string): ShotSection[] {
	const sections: ShotSection[] = [];
	const used = new Map<string, number>();
	let cur: ShotSection | null = null;
	const open = (heading: string | null) => {
		const ht = heading ? headingTime(heading) : null;
		cur = {
			index: sections.length,
			heading,
			title: heading === null ? '' : ht ? ht.title : heading,
			time: ht?.time ?? null,
			shots: []
		};
		sections.push(cur);
	};
	for (const raw of String(brief ?? '')
		.replace(/\r\n?/g, '\n')
		.split('\n')) {
		if (!raw.trim()) continue;
		const heading = readHeading(raw);
		if (heading !== null) {
			open(heading);
			continue;
		}
		const shot = readShot(raw);
		if (!shot) continue;
		const base = shotKey(shot.tag, shot.text);
		const n = (used.get(base) ?? 0) + 1;
		used.set(base, n);
		shot.key = n === 1 ? base : `${base}-${n}`;
		if (!cur) open(null);
		(cur as ShotSection | null)!.shots.push(shot);
	}
	return sections;
}

// ---------- writing ----------

/** One shot as a line: "! Photo: words". */
export const shotLine = (s: Pick<Shot, 'tag' | 'must' | 'text'>) =>
	`${s.must ? '! ' : ''}${s.tag ? `${TAG_WORDS[s.tag]}: ` : ''}${s.text}`;

/**
 * The plain text the brief is stored as: a heading line with its colon, its shots under it, a
 * blank line between sections. Reading it back gives the same sections and shots.
 */
export function serializeShotList(
	sections: readonly Pick<ShotSection, 'heading' | 'shots'>[]
): string {
	return sections
		.map((sec) =>
			[...(sec.heading === null ? [] : [`${sec.heading}:`]), ...sec.shots.map(shotLine)].join('\n')
		)
		.filter(Boolean)
		.join('\n\n');
}

// ---------- reading it for a person ----------

export const allShots = (sections: readonly ShotSection[]): Shot[] =>
	sections.flatMap((s) => s.shots);

/** How far a list has got: ticks for lines no longer on it are not counted. */
export function shotProgress(
	brief: string,
	ticks: Readonly<Record<string, unknown>>
): { got: number; total: number } {
	const shots = allShots(parseShotList(brief));
	return { got: shots.filter((s) => ticks[s.key]).length, total: shots.length };
}

/** "None yet, 24 to go", "8 of 24 got" or "All 24 got". */
export const progressWords = ({ got, total }: { got: number; total: number }): string =>
	!got ? `None yet, ${total} to go` : got === total ? `All ${total} got` : `${got} of ${total} got`;

export type ShotFilter = 'all' | 'photo' | 'video';

/** A shot shows for a job unless it is tagged for the other one (untagged, both and detail show for either). */
export function shotShows(shot: Pick<Shot, 'tag'>, filter: ShotFilter): boolean {
	if (filter === 'all') return true;
	return shot.tag === null || shot.tag === 'both' || shot.tag === 'detail' || shot.tag === filter;
}

/** How many shots show under each filter. */
export function shotCounts(sections: readonly ShotSection[]): Record<ShotFilter, number> {
	const shots = allShots(sections);
	return {
		all: shots.length,
		photo: shots.filter((s) => shotShows(s, 'photo')).length,
		video: shots.filter((s) => shotShows(s, 'video')).length
	};
}

/** True when the list uses a Photo or Video tag at all (otherwise the filter is no use). */
export const hasJobTags = (sections: readonly ShotSection[]): boolean =>
	allShots(sections).some((s) => s.tag === 'photo' || s.tag === 'video');

/** The headings and shots as plain sentences, for search: no tags, stars or bracket marks. */
export function shotListWords(brief: string): string[] {
	return parseShotList(brief).flatMap((sec) => [
		...(sec.heading ? [sec.heading] : []),
		...sec.shots.map((s) =>
			s.text
				.replace(/[()[\]]/g, '')
				.replace(/\s+/g, ' ')
				.trim()
		)
	]);
}

/** "16:30" or minutes after midnight to minutes; null when it is neither. */
export function toMinutes(now: string | number): number | null {
	if (typeof now === 'number') return Number.isFinite(now) ? now : null;
	const m = /^(\d{1,2}):(\d{2})/.exec(now);
	return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * The section that fits the clock, when headings carry times: the latest timed section that has
 * started; a "Before" section holds until its time. Null when no heading has a time or it is
 * earlier than all of them. After the last timed section it stays on the last.
 */
export function sectionAt(
	sections: readonly ShotSection[],
	now: string | number
): ShotSection | null {
	const at = toMinutes(now);
	if (at === null) return null;
	const timed = sections.filter((s) => s.time);
	let best: ShotSection | null = null;
	for (const s of timed) {
		if (s.time!.before || s.time!.minutes > at) continue;
		if (!best || s.time!.minutes >= best.time!.minutes) best = s;
	}
	if (best) return best;
	const before = timed.filter((s) => s.time!.before && at < s.time!.minutes);
	return before.sort((a, b) => a.time!.minutes - b.time!.minutes)[0] ?? null;
}

// ---------- tricky bits ----------

export type SituationKey = 'low-light' | 'candlelight' | 'candids' | 'food' | 'stage' | 'outdoor';

export interface Situation {
	key: SituationKey;
	label: string;
	/** One plain line a leader sees when choosing it. */
	hint: string;
}

/** What can make a shoot tricky. The field cards have a section for each (the key is the anchor). */
export const SITUATIONS: readonly Situation[] = [
	{ key: 'low-light', label: 'Low light', hint: 'Dim rooms, evening, no flash.' },
	{ key: 'candlelight', label: 'Candlelight', hint: 'Candles and a dark sanctuary.' },
	{
		key: 'candids',
		label: 'Candids',
		hint: 'People mixing, children, moments that do not repeat.'
	},
	{ key: 'food', label: 'Food', hint: 'A meal, tables, the serving line.' },
	{ key: 'stage', label: 'Stage', hint: 'Lights, a platform, people on a stage.' },
	{ key: 'outdoor', label: 'Outdoors', hint: 'Sun, shade, weather.' }
];

export const SITUATION_KEYS: readonly SituationKey[] = SITUATIONS.map((s) => s.key);

export const isSituation = (v: unknown): v is SituationKey =>
	typeof v === 'string' && (SITUATION_KEYS as readonly string[]).includes(v);

/** Keys from a comma list (or an array): known ones only, once each, in the list's own order. */
export function cleanSituations(raw: unknown): SituationKey[] {
	const asked = new Set(
		(Array.isArray(raw) ? raw.map(String) : String(raw ?? '').split(','))
			.map((v) => v.trim().toLowerCase())
			.filter(isSituation)
	);
	return SITUATION_KEYS.filter((k) => asked.has(k));
}

export const situationLabel = (k: string): string =>
	SITUATIONS.find((s) => s.key === k)?.label ?? k;
