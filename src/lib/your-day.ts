// The top of the service page (docs/FEATURE-RULES.md "Service page", "Your day"): am I on, what job,
// when do I arrive, and what do I need to do. Pure: the page draws the first three from the header's
// own chips at once (`dayFromChips`), and the whole of it when "Your part" is in (`dayFromPart`).
import { slotTeam } from './rota-teams.js';
import { callTimeValue, cleanCallTime, callTimeWords, type CallTimeRow } from './service-times.js';
import { clockIn, type YouChip } from './service-page.js';
import { withAmPm } from './team.js';
import { mayAnswer, rotaAnswerWords, seatAnswerWords, type YourPart } from './your-part.js';

/** One job on the day: "Sound", "Contemporary, 9:00 am", "8:00 am", "Sanctuary". */
export interface DayJob {
	job: string;
	when: string;
	/** The service's own time, to sort by; null when it has none here. */
	time: string | null;
	arrive: string;
	room: string;
	tone: string | null;
}

/** One thing with one answer: a rota row (every job on it), a band place, or the choir. */
export interface DayAsk {
	key: string;
	kind: 'rota' | 'seat' | 'choir';
	jobs: DayJob[];
	/** `wait` is the only one that asks; the rest are said in words with a way to change it. */
	state: 'yes' | 'no' | 'wait' | 'away';
	words: string;
}

/** A special service's name can carry its own start ("Christmas Eve 5:00 pm"): never said twice. */
const when = (service: string, time: string | null) =>
	[service, time && !clockIn(service) ? withAmPm(time) : ''].filter(Boolean).join(', ');

/**
 * The part with each AV or Creative job's "arrive by" set to the time a leader gave that team for
 * this day ("Be there by", the Times section), where they gave one. Without it the usual minutes
 * stand, so the page never shows two different times for one person.
 */
export function withCallTimes(part: YourPart, rows: readonly CallTimeRow[] | undefined): YourPart {
	const set = new Map((rows ?? []).map((r) => [r.key, callTimeValue(r.value)]));
	return {
		...part,
		rota: part.rota.map((r) => ({
			...r,
			jobs: r.jobs.map((j) => {
				// A hub-made team's part has an id of its own, so AV's time never reaches it.
				const said = set.get(`${r.id}|${slotTeam(j.slot)}`);
				const arrive = said ? callTimeWords(said) : j.arrive && withAmPm(j.arrive);
				return { ...j, arrive: arrive || null };
			})
		}))
	};
}

/** The day before "Your part" is in: the jobs, with one answer for the lot. */
export function dayFromChips(chips: readonly YouChip[]): DayAsk[] {
	if (!chips.length) return [];
	const yes = chips.every((c) => c.answer === 'yes');
	return [
		{
			key: 'first',
			kind: 'rota',
			jobs: chips.map((c) => ({
				job: c.job,
				when: when(c.service, c.time),
				time: c.time,
				arrive: '',
				room: '',
				tone: c.tone
			})),
			state: yes ? 'yes' : 'wait',
			words: yes ? "You've said you'll be there" : 'Not answered yet'
		}
	];
}

export function dayFromPart(part: YourPart, chips: readonly YouChip[] = []): DayAsk[] {
	const out: DayAsk[] = part.rota.map((r): DayAsk => ({
		key: r.id,
		kind: 'rota',
		jobs: r.jobs.map((j) => ({
			job: j.job,
			when: when(j.service, j.time),
			time: j.time,
			arrive: j.arrive ?? '',
			room: j.room,
			tone: j.tone
		})),
		state: r.away ? 'away' : r.confirmed ? 'yes' : 'wait',
		words: rotaAnswerWords(r)
	}));
	for (const s of part.seats) {
		// A band place holds no service time of its own: the header's chip for it does.
		const chip = chips.find((c) => c.service === s.name && c.job === s.position);
		out.push({
			key: s.serviceKey,
			kind: 'seat',
			jobs: [
				{
					job: s.position,
					when: when(s.name, chip?.time ?? null),
					time: chip?.time ?? null,
					arrive: s.callTime ? callTimeWords(s.callTime) : '',
					room: '',
					tone: chip?.tone ?? null
				}
			],
			state: s.declined ? 'no' : s.confirmed ? 'yes' : 'wait',
			words: seatAnswerWords(s)
		});
	}
	// A job held only through the service's shoot crew has no rota row to answer: said as a plain yes.
	for (const c of chips.filter((x) => x.crew))
		out.push({
			key: `crew:${c.service}:${c.job}`,
			kind: 'rota',
			jobs: [
				{
					job: c.job,
					when: when(c.service, c.time),
					time: c.time,
					arrive: '',
					room: '',
					tone: c.tone
				}
			],
			state: 'yes',
			words: "You're on the shoot crew"
		});
	if (part.choir) {
		const a = part.choir.answer;
		out.push({
			key: 'choir',
			kind: 'choir',
			jobs: [{ job: 'Choir', when: '', time: null, arrive: '', room: '', tone: null }],
			state: a || 'wait',
			words:
				a === 'yes' ? "You've said you'll sing" : a === 'no' ? "You can't sing" : 'Can you sing?'
		});
	}
	// Earliest first, as the services run; the choir's question has no time and goes last.
	const at = (a: DayAsk) =>
		a.jobs.map((j) => (j.time && cleanCallTime(withAmPm(j.time))) || '99:99').sort()[0] ?? '99:99';
	return out.sort((a, b) => at(a).localeCompare(at(b)));
}

/** Holding a job or place, or singing: an unanswered choir Sunday is a question, not a part. */
const isOn = (a: DayAsk) =>
	a.kind === 'choir' ? a.state === 'yes' : a.state !== 'no' && a.state !== 'away';

/** The one line that answers "am I on?". */
export function dayHeadline(
	asks: readonly DayAsk[],
	{ past, today, acting = false }: { past: boolean; today: boolean; acting?: boolean }
): string {
	const not = asks.some(isOn) ? '' : 'not ';
	const day = today ? 'today' : 'this day';
	if (past) return `${acting ? 'They' : 'You'} were ${not}on this day`;
	return `${acting ? "They're" : "You're"} ${not}on ${day}`;
}

/** Whether the page should ask for an answer to this one: waiting, and theirs to give. */
export const asksNow = (a: DayAsk, part: Pick<YourPart, 'past' | 'acting'>): boolean =>
	a.state === 'wait' && mayAnswer(part);
