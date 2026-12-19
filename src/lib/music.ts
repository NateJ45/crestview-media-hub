// Music a worship leader adds to a song or a service (docs/FEATURE-RULES.md "Music files"). Pure:
// the labels, the limits, how a song's name is matched, and what the page is given.
import { titleKey } from './licensing.js';
import { cleanSongKey } from './service-order.js';

/** The largest one file may be. A voice memo of an hour or so fits; a long WAV may not. */
export const MUSIC_MAX_BYTES = 40_000_000;
export const MUSIC_MAX_WORDS = '40 MB';
export const PART_MAX = 40;
export const URL_MAX = 500;
/** Files on one song, or on one whole service. */
export const MUSIC_PER_ITEM = 20;

export const MUSIC_LABELS = {
	chart: 'Chord chart',
	lead: 'Lead sheet',
	lyrics: 'Lyrics',
	recording: 'Recording',
	other: 'Other'
} as const;
export type MusicLabel = keyof typeof MUSIC_LABELS;
export const isMusicLabel = (v: unknown): v is MusicLabel =>
	typeof v === 'string' && Object.hasOwn(MUSIC_LABELS, v);

export const PART_IDEAS = [
	'Melody',
	'Soprano',
	'Alto',
	'Tenor',
	'Bass',
	'Piano',
	'Guitar',
	'Drums'
];

/** What the file picker offers. The server reads the bytes and has the last word. */
export const MUSIC_ACCEPT =
	'.pdf,.docx,.jpg,.jpeg,.png,.webp,.m4a,.mp3,.wav,.aac,application/pdf,image/jpeg,image/png,image/webp,audio/*';

export const LICENSE_LINE = 'Only add music the church is licensed to share.';
export const MUSIC_TAKES = 'PDF, Word (.docx), JPG, PNG, WebP, M4A, MP3, WAV and AAC files';
export const TOO_BIG = `That file is over ${MUSIC_MAX_WORDS}, so it was not added.`;

export type MusicKind = 'pdf' | 'image' | 'word' | 'audio' | 'link';

export function musicKind(type: string, url: string): MusicKind {
	if (url) return 'link';
	if (type === 'application/pdf') return 'pdf';
	if (type.startsWith('image/')) return 'image';
	return type.startsWith('audio/') ? 'audio' : 'word';
}

export const KIND_WORDS: Record<MusicKind, string> = {
	pdf: 'PDF',
	image: 'Picture',
	word: 'Word file',
	audio: 'Recording',
	link: 'Link'
};

/** One file or link as the page draws it. Never where it is stored. */
export interface MusicView {
	id: string;
	/** The row that puts it here, for a leader to take off. */
	useId: number;
	kind: MusicKind;
	label: MusicLabel;
	part: string;
	songKey: string;
	/** The uploaded document's own name; '' for a recording, a picture or a link. */
	name: string;
	/** A link's address; '' for a file. */
	url: string;
	size: number;
	/** The song it was added for, when that is not the song it is on now. */
	forSong: string;
}

/** A file this song had before, offered again. */
export interface MusicOffer extends Omit<MusicView, 'useId' | 'forSong'> {
	/** "2026-11-08", or '' when it was never on a service that can be named. */
	last: string;
}

/** One service's music: by the order item's id, and what belongs to the whole service. */
export interface ServiceMusic {
	items: Record<string, MusicView[]>;
	whole: MusicView[];
}
export const noMusic = (): ServiceMusic => ({ items: {}, whole: [] });
export const countMusic = (m: ServiceMusic | undefined): number =>
	m ? m.whole.length + Object.values(m.items).reduce((n, l) => n + l.length, 0) : 0;

export const musicHref = (id: string, download = false) =>
	`/music-file/${id}${download ? '?download' : ''}`;

/** "Chord chart, key of G", "Recording, Alto, key of D". */
export function musicWords(m: Pick<MusicView, 'label' | 'part' | 'songKey'>): string {
	return [
		// "Other" beside a name of its own says nothing.
		m.label === 'other' && m.part ? '' : MUSIC_LABELS[m.label],
		m.part,
		m.songKey ? `key of ${m.songKey}` : ''
	]
		.filter(Boolean)
		.join(', ');
}

const NOISE =
	/\b(?:in|key of|key)\s+(?:of\s+)?[A-G](?:[#b♯♭]|\s*(?:sharp|flat))?m?\b(?=\s*(?:$|[,;/+&-]))|\bcapo\s*\d+\b/gi;

/**
 * The keys a song's name is matched on. "Song One (Key of G)", "song one" and "Song One - capo 2"
 * are one song, and a line holding several songs ("Song One / Song Two") is each of them.
 */
export function songKeysOf(title: string): string[] {
	const bare = title.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ');
	const keys = (bare.trim() ? bare : title)
		.split(/\s*(?:\/|;|\+|\s\|\s)\s*/)
		.map((part) => titleKey(part.replace(NOISE, ' ')))
		.filter(Boolean);
	return [...new Set(keys)];
}

export const sameSong = (a: readonly string[], b: readonly string[]) =>
	a.some((k) => b.includes(k));

/** A part or a short name: one line, trimmed; null when too long. */
export function cleanPart(v: string): string | null {
	const t = v.replace(/\s+/g, ' ').trim();
	return t.length > PART_MAX ? null : t;
}

/** A web address a person typed, or null. "example.com/song" becomes https. */
export function cleanLink(v: string): string | null {
	const t = v.trim();
	if (!t || t.length > URL_MAX || /\s/.test(t)) return null;
	try {
		const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`);
		const web = u.protocol === 'https:' || u.protocol === 'http:';
		return web && u.hostname.includes('.') && !u.username && !u.password ? u.href : null;
	} catch {
		return null;
	}
}

/** The details typed beside a file, checked. */
export function checkDetails(i: {
	label: string;
	part: string;
	songKey: string;
}):
	{ ok: true; label: MusicLabel; part: string; songKey: string } | { ok: false; message: string } {
	if (!isMusicLabel(i.label)) return { ok: false, message: 'Say what it is first.' };
	const part = cleanPart(i.part);
	if (part === null) return { ok: false, message: `Keep the part under ${PART_MAX} characters.` };
	const songKey = cleanSongKey(i.songKey);
	if (songKey === null) return { ok: false, message: 'Write the key like G, Bb, F#m or C.' };
	return { ok: true, label: i.label, part, songKey };
}

/** A first guess at what a picked file is, from its name. The person can change it. */
export function guessLabel(name: string, type = ''): MusicLabel {
	if (type.startsWith('audio/') || /\.(m4a|mp3|wav|aac)$/i.test(name)) return 'recording';
	if (/lyric|words/i.test(name)) return 'lyrics';
	if (/lead\s*sheet|\blead\b|hymn|sheet/i.test(name.replace(/[_-]/g, ' '))) return 'lead';
	return 'chart';
}

export function guessPart(name: string): string {
	const n = name.replace(/[_-]/g, ' ');
	return PART_IDEAS.find((p) => new RegExp(`\\b${p}\\b`, 'i').test(n)) ?? '';
}

export function sizeWords(bytes: number): string {
	if (!bytes) return '';
	return bytes < 1_000_000
		? `${Math.max(1, Math.round(bytes / 1000))} KB`
		: `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 1 : 0)} MB`;
}

/** "November 8, 2026": the date a file was last used, the year said because it may be an old one. */
export const shortDateOf = (iso: string): string =>
	new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', {
		month: 'long',
		day: 'numeric',
		year: 'numeric',
		timeZone: 'UTC'
	});
