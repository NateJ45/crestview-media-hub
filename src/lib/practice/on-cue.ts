// "On cue": timing the next slide. Placeholder words written for this drill only (never a real
// hymn, song or liturgy). Pure scoring; the component only runs the clock.
import { clampScore, passed } from './drills.js';

export interface CueText {
	id: string;
	title: string;
	/** 'sung' runs slower than 'read'. */
	kind: 'sung' | 'read';
	lines: readonly string[];
}

export const CUE_TEXTS: readonly CueText[] = [
	{
		id: 'morning',
		title: 'Morning song (practice words)',
		kind: 'sung',
		lines: [
			'The morning light is on the hill',
			'and all the town is waking',
			'we bring the day we have to fill',
			'and hands for any making',
			'so lead us gently as we go',
			'and keep us kind and steady'
		]
	},
	{
		id: 'reading',
		title: 'Responsive reading (practice words)',
		kind: 'read',
		lines: [
			'We gather from many streets and houses',
			'and we are glad to be together',
			'Some of us arrive rested and ready',
			'and some of us arrive worn out',
			'There is a seat here for each one',
			'so let us begin together'
		]
	},
	{
		id: 'table',
		title: 'Evening song (practice words)',
		kind: 'sung',
		lines: [
			'Pull up a chair beside the door',
			'there is bread enough to share',
			'tell what the week has had in store',
			'and leave a little there',
			'the lamps are lit the night is mild',
			'and no one sits alone'
		]
	}
];

/** Milliseconds each word is held. */
export const wordMs = (kind: CueText['kind']): number => (kind === 'sung' ? 620 : 440);

export const wordsOf = (line: string): string[] => line.split(/\s+/).filter(Boolean);

export const lineMs = (text: CueText, i: number): number =>
	wordsOf(text.lines[i]).length * wordMs(text.kind);

export type CueBand = 'early' | 'ontime' | 'late';

export const BAND_WORDS: Record<CueBand, string> = {
	early: 'Early',
	ontime: 'On time',
	late: 'Late'
};

/** The calm band, as milliseconds before the line's end (negative = after it). */
export const CUE_WINDOW = { before: 1200, after: 200 } as const;

/** `offset` is press time minus the moment the next line starts (negative = before). */
export function bandForOffset(offset: number): CueBand {
	if (offset < -CUE_WINDOW.before) return 'early';
	if (offset > CUE_WINDOW.after) return 'late';
	return 'ontime';
}

/** Learn mode, no clock: the last two words of the line are the moment. */
export function bandForWord(wordIndex: number, words: number): CueBand {
	return wordIndex >= Math.max(0, words - 2) ? 'ontime' : 'early';
}

export interface CueScore {
	score: number;
	counts: Record<CueBand, number>;
	clean: boolean;
	passed: boolean;
}

/** One band per line. A near miss (within 600ms of the band) is worth half. */
export function scoreCue(offsets: readonly number[]): CueScore {
	const counts: Record<CueBand, number> = { early: 0, ontime: 0, late: 0 };
	let points = 0;
	for (const o of offsets) {
		const band = bandForOffset(o);
		counts[band]++;
		if (band === 'ontime') points += 1;
		else if (o >= -CUE_WINDOW.before - 600 && o <= CUE_WINDOW.after + 600) points += 0.5;
	}
	const score = offsets.length ? clampScore((100 * points) / offsets.length) : 0;
	return {
		score,
		counts,
		clean: offsets.length > 0 && counts.ontime === offsets.length,
		passed: passed(score)
	};
}
