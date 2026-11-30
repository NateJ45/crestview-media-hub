// The three number tiles at the top of each /admin/report view, kept pure so they are tested
// without a database. Each tile is a value, a word (its label) and the change against the
// previous period of the same length, in words ("up 3 since the 30 days before"), never a bare
// arrow or a red or green number. Counts only: nothing here can hold a name.
import {
	baseline,
	changeWords,
	periodStart,
	shiftDay,
	type DailyStats,
	type PeriodDays
} from './report.js';
import { orderUse, type UsageDay } from './order-use.js';
import { helpfulSummary, type GuideRef, type HelpfulDay } from './wiki/helpful.js';

/** A count in the period and in the period of the same length just before it. */
export interface PeriodPair {
	now: number;
	before: number;
}
export type ByPeriod = Record<PeriodDays, PeriodPair>;

export type ReportView = 'trends' | 'cover' | 'numbers' | 'hub';

export interface Tile {
	label: string;
	value: string | number;
	/** The change in words, or what the number covers when there is nothing to compare yet. */
	hint: string;
	tone?: 'neutral' | 'warn';
}

/** "the 30 days before", "the year before". */
export const beforeWords = (days: number) =>
	days === 365 ? 'the year before' : `the ${days} days before`;
const agoWords = (days: number) => (days === 365 ? 'a year ago' : `${days} days ago`);

/** "up 3 since the 30 days before" for a count over a period. '' with nothing to compare. */
export function flowChange(
	pair: PeriodPair | null,
	days: number,
	enoughHistory: boolean,
	unit?: [string, string]
): string {
	if (!pair || !enoughHistory) return '';
	const d = pair.now - pair.before;
	if (d === 0) return `no change since ${beforeWords(days)}`;
	const n = Math.abs(d);
	const u = unit ? ` ${n === 1 ? unit[0] : unit[1]}` : '';
	return `${d > 0 ? 'up' : 'down'} ${n}${u} since ${beforeWords(days)}`;
}

/**
 * The change in a number that is a reading on one day (jobs filled, people on the rota) since
 * one period ago: the stored day on or before that date. With no row that old it falls back
 * to the earliest stored day in the period, named by date, so a young hub still shows a change.
 */
export function snapshotChange(
	rows: DailyStats[],
	today: string,
	days: number,
	now: number | null,
	pick: (s: DailyStats) => number | null,
	unit?: [string, string]
): string {
	if (now === null) return '';
	const from = periodStart(today, days);
	const old = [...rows].reverse().find((r) => r.day <= from);
	const ref = old ?? baseline(rows, today, days);
	const was = ref ? pick(ref) : null;
	if (!ref || was === null) return '';
	if (!old) return changeWords(now - was, ref.day, unit);
	const d = now - was;
	if (d === 0) return `no change since ${agoWords(days)}`;
	const n = Math.abs(d);
	const u = unit ? ` ${n === 1 ? unit[0] : unit[1]}` : '';
	return `${d > 0 ? 'up' : 'down'} ${n}${u} since ${agoWords(days)}`;
}

export interface TileInput {
	view: ReportView;
	days: PeriodDays;
	today: string;
	current: DailyStats;
	rows: DailyStats[];
	/** First day the stored numbers cover (countingSince). */
	since: string;
	enquiries: ByPeriod;
	declines: ByPeriod;
	asks: ByPeriod;
	fills: ByPeriod;
	usage: UsageDay[];
	helpful: HelpfulDay[];
	guides: GuideRef[];
}

/** Up to three tiles for a view and period. */
export function reportTiles(i: TileInput): Tile[] {
	const { days, today } = i;
	// The previous period is only fair to compare when the counting reaches back to its start.
	const enough = i.since <= shiftDay(today, -2 * days + 1);
	const rate = i.current.weeks8.rate;
	if (i.view === 'trends') {
		return [
			{
				label: 'Jobs filled',
				value: rate === null ? 'None yet' : `${rate}%`,
				hint:
					snapshotChange(i.rows, today, days, rate, (s) => s.weeks8.rate, ['point', 'points']) ||
					'Next 8 weeks'
			},
			{
				label: 'Open slots',
				value: i.current.weeks8.open,
				hint:
					snapshotChange(i.rows, today, days, i.current.weeks8.open, (s) => s.weeks8.open) ||
					'Next 8 weeks',
				tone: i.current.weeks8.open > 0 ? 'warn' : 'neutral'
			},
			{
				label: 'Trained on a job',
				value: i.current.people.trainedAny,
				hint:
					snapshotChange(
						i.rows,
						today,
						days,
						i.current.people.trainedAny,
						(s) => s.people.trainedAny
					) || 'At least one job'
			}
		];
	}
	if (i.view === 'cover') {
		return [
			{
				label: "Can't make it",
				value: i.declines[days].now,
				hint: flowChange(i.declines[days], days, enough) || 'Told the hub'
			},
			{
				label: 'Asks sent',
				value: i.asks[days].now,
				hint: flowChange(i.asks[days], days, enough) || 'To people who could cover'
			},
			{
				label: 'Filled by an ask',
				value: i.fills[days].now,
				hint: flowChange(i.fills[days], days, enough) || 'Someone said yes'
			}
		];
	}
	if (i.view === 'numbers') {
		return [
			{
				label: 'People on the rota',
				value: i.current.people.onRota,
				hint:
					snapshotChange(i.rows, today, days, i.current.people.onRota, (s) => s.people.onRota) ||
					'From the Roster'
			},
			{
				label: 'Signed in',
				value: i.current.signIns.last30,
				hint:
					snapshotChange(i.rows, today, days, i.current.signIns.last30, (s) => s.signIns.last30) ||
					'Last 30 days'
			},
			{
				label: 'Try a Sunday enquiries',
				value: i.enquiries[days].now,
				hint:
					flowChange(i.enquiries[days], days, enough, ['enquiry', 'enquiries']) ||
					'New in the period'
			}
		];
	}
	const views = orderUse(i.usage, today, days).views;
	const viewsBefore = orderUse(i.usage, shiftDay(today, -days), days).views;
	const h = helpfulSummary(i.helpful, i.guides, today, days);
	const hBefore = helpfulSummary(i.helpful, i.guides, shiftDay(today, -days), days);
	return [
		{
			label: 'Opens of the usual order',
			value: views,
			hint: flowChange({ now: views, before: viewsBefore }, days, enough) || 'Opens only, never who'
		},
		{
			label: 'Guide answers',
			value: h.yes + h.no,
			hint:
				flowChange({ now: h.yes + h.no, before: hBefore.yes + hBefore.no }, days, enough) ||
				'Yes and No taps, never who'
		}
	];
}
