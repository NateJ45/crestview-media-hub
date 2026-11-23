/** One row of a `DumbbellChart`: days this year and last year, in the pace's words. */
export interface DumbbellRow {
	name: string;
	/** Days this year (null when they did not serve or left). */
	current: number | null;
	/** Days last year, or null when none. */
	prev: number | null;
	/** Colour of the dot; `word` always says the same thing. */
	tone: 'info' | 'warn' | 'bad';
	word: string;
	/** Off the rota now: greyed, last year only, with "Left". */
	left?: boolean;
	/** Extra words for the screen-reader table (what a badge says). */
	note?: string;
}
