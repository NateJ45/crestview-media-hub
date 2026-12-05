// Live captions, the pure side (docs/CAPTIONS-PLAN.md): limits, cleaning what the model said,
// and the shape of a caption link. No D1, no secrets here, so the booth page and the specs share it.

export const CAPTION_MODEL = '@cf/openai/whisper-large-v3-turbo';

export const CAPTION_LIMITS = {
	/** Longest piece of audio accepted, in bytes (about 6 seconds of 16 kHz mono 16-bit is 192 KB). */
	chunkBytes: 400_000,
	/** The model is asked for no more than this many seconds' worth at once. */
	chunkSeconds: 6,
	/** Model calls a day, whatever asks. */
	perDay: 6000,
	/** Pieces in one run (about 8 hours at 6 seconds). */
	perRun: 4800,
	/** Least gap between two pieces in one run, ms (a booth sends one about every 6 seconds). */
	minGapMs: 3000,
	/** The model gets this long. */
	timeoutMs: 15_000,
	/** Lines kept while a run is live. */
	bufferLines: 120,
	/** And no older than this, in minutes. */
	bufferMinutes: 10,
	/** A line longer than this is cut (a model that loops). */
	lineChars: 400,
	/** Characters of one kept transcript. */
	transcriptChars: 400_000,
	/** A watch or OBS link is good this long, in days. */
	linkDays: 90,
	label: 80
};

/** Phrases the model invents out of silence or noise. A line that is only one of these goes. */
const PHANTOMS = [
	'thank you',
	'thanks for watching',
	'thank you for watching',
	'thanks for listening',
	'please subscribe',
	'subscribe to my channel',
	'you',
	'bye',
	'bye bye',
	'music',
	'applause',
	'silence'
];

function plain(s: string): string {
	return s
		.toLowerCase()
		.replace(/[^\p{L}\p{N}\s]/gu, '')
		.replace(/\s+/g, ' ')
		.trim();
}

/**
 * What the model said, made safe to show: tidy spaces, bracketed sound notes dropped, phantom
 * lines dropped, a looping line cut, and a line equal to the one before it dropped. '' = show
 * nothing.
 */
export function cleanCaption(raw: unknown, previous = ''): string {
	if (typeof raw !== 'string') return '';
	let s = raw
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\[[^\]]{0,40}\]|\([^)]{0,40}\)|\*[^*]{0,40}\*/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	if (!s) return '';
	const p = plain(s);
	if (!p || PHANTOMS.includes(p)) return '';
	if (previous && p === plain(previous)) return '';
	// The same word over and over is a model stuck on noise.
	const words = p.split(' ');
	if (words.length >= 8 && new Set(words).size <= 2) return '';
	if (s.length > CAPTION_LIMITS.lineChars) s = `${s.slice(0, CAPTION_LIMITS.lineChars).trimEnd()}…`;
	return s;
}

/** The label a leader types for a run ("Sunday 10:30"), cut to a fit length, no control characters. */
export function cleanLabel(raw: unknown): string {
	if (typeof raw !== 'string') return '';
	return raw
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, CAPTION_LIMITS.label);
}

/** A viewer's lines, as the feed sends them. */
export interface CaptionLine {
	n: number;
	text: string;
}

export interface CaptionFeed {
	/** The switch is on and a run is live. */
	live: boolean;
	/** Paused: the model could not be reached or a limit was met. A calm word, never an error. */
	paused: string | null;
	lines: CaptionLine[];
	/** Pass back as `after` next time. */
	last: number;
	/** The run id, so a viewer notices a new run and starts clean. */
	run: string | null;
}

export type LinkKind = 'watch' | 'obs';
export const isLinkKind = (v: unknown): v is LinkKind => v === 'watch' || v === 'obs';

/** The honest line every view carries. */
export const CAPTION_STATUS_LINE = 'Captions are automatic and may be wrong.';
