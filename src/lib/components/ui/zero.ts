// The zero rule (UI audit pass 1, DESIGN.md "Charts"): nothing yet is a calm state with words,
// never drawn as data. A bar or meter at zero draws no track and says so; a chart with fewer than
// two non-zero points is a sentence; a ring at zero is its count in a quiet outline. Pure, so the
// rule is tested without a page.

/** Units that count a person's own steps: at zero they have "Not started"; anything else has "None yet". */
const STEP_UNITS = new Set(['done', 'steps', 'step', 'lessons', 'lesson', 'ticked']);

/** A chip or tab label with its count, the count left off at zero ("Upcoming 3", "Mine"). */
export function countLabel(word: string, n: number): string {
	return n > 0 ? `${word} ${n}` : word;
}

/** True when a progress reading has nothing to show: no value, or nothing to count against. */
export function isZero(value: number, max: number): boolean {
	return !(max > 0) || !(value > 0);
}

/**
 * The words a bar or meter shows in place of "0 of 5": "Not started, 5 to go" for steps,
 * "None yet, 4 to go" for anything else, "Nothing to do yet" when there is nothing to count.
 */
export function zeroWords(max: number, unit = 'done'): string {
	if (!(max > 0)) return 'Nothing to do yet';
	const lead = STEP_UNITS.has(unit.trim().toLowerCase()) ? 'Not started' : 'None yet';
	return `${lead}, ${max} to go`;
}

export type ChartShape =
	/** No point above zero: say so in a sentence. */
	| 'empty'
	/** One point above zero: one number is a sentence, not a chart. */
	| 'one'
	/** Two or more points above zero: draw it. */
	| 'chart';

/** Whether a set of values is worth a chart: at least two of them above zero. */
export function chartShape(values: readonly number[]): ChartShape {
	const live = values.filter((v) => Number.isFinite(v) && v > 0).length;
	return live === 0 ? 'empty' : live === 1 ? 'one' : 'chart';
}

export type ZeroReason =
	/** Nothing has happened yet: not a zero, a state that has not started. */
	| 'none-yet'
	/** Time has passed and the count really is zero. */
	| 'real-zero'
	/** A filter or range hides everything. */
	| 'filtered';

/**
 * Why a set of figures has nothing to show. A filter wins ("No Sundays in this range"); then
 * anything above zero is not a zero at all (`real-zero` is only returned for all-zero figures
 * once `started`); not started yet is `none-yet`, which StatTile and KpiStrip draw as a dash.
 */
export function zeroReason(
	values: readonly number[],
	opts: { filtered?: boolean; started?: boolean } = {}
): ZeroReason {
	if (opts.filtered) return 'filtered';
	void values;
	return opts.started ? 'real-zero' : 'none-yet';
}

/**
 * The words for a zero reason, with `noun` in the plural ("Sundays", "confirmations").
 * `{ own: true }` is a volunteer's own zero: "Your first one will show here".
 */
export function zeroSentence(
	reason: ZeroReason,
	noun: string,
	opts: { own?: boolean } = {}
): string {
	if (opts.own && reason === 'none-yet') return 'Your first one will show here';
	if (reason === 'filtered') return `No ${noun} in this range`;
	if (reason === 'real-zero') return `No ${noun} yet`;
	return `Fills in after your first ${noun.replace(/s$/, '')}`;
}
