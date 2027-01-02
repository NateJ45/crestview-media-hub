// What is still open on a coming date, named, for the leader who may fill it (DESIGN.md "Open
// places you can press"). The shared, pure side: one open job on one service, its words, and the
// one way a place is named before and after the hub has made it. The server side is `openOn`
// (src/lib/server/service-page/open-places.ts).
import type { LeadSeat } from './service-lead.js';
import type { CardTeam } from './service-page.js';

/** A job with places open on one service of a coming date. */
export interface OpenJob {
	team: CardTeam;
	/** The job's words: "Sound". */
	job: string;
	/** Its open places (`placeKey`). */
	keys: string[];
	/** First name of whoever said they can't, while nobody else has it. Its own leader only. */
	no?: string;
	/** First name of whoever was asked, once every open place of it has an ask out. Its own leader only. */
	asked?: string;
}

/** One service of a rota row, or its whole day, with what is open at it. */
export interface OpenLine {
	/** "Contemporary", "All day", or '' where the row is one service and says so already. */
	at: string;
	jobs: OpenJob[];
}

/** A band place by what it is, not by its row: the hub makes the row when a leader first looks. */
export const bandPlace = (serviceKey: string, positionId: string, seat: number): string =>
	`band:${serviceKey}|${positionId}|${seat}`;

/** The name `OpenJob.keys` gives a place of the leader part. */
export const placeKey = (s: Pick<LeadSeat, 'slot' | 'band'>): string =>
	s.band ? bandPlace(s.band.serviceKey, s.band.positionId, s.band.seat) : (s.slot ?? '');

/** The places of a leader part that an open job names, in its own order. */
export function seatsNamed(
	seats: Readonly<Record<string, LeadSeat>> | undefined,
	rowId: string,
	keys: readonly string[]
): LeadSeat[] {
	const on = Object.values(seats ?? {}).filter((s) => s.rowId === rowId);
	return keys.flatMap((k) => on.find((s) => placeKey(s) === k) ?? []);
}

/** The lines once `n` places of one job have someone: the job goes with its last open place. */
export const withoutPlaces = (
	lines: readonly OpenLine[],
	at: string,
	job: Pick<OpenJob, 'team' | 'job'>,
	n: number
): OpenLine[] =>
	lines
		.map((l) =>
			l.at !== at
				? l
				: {
						...l,
						jobs: l.jobs.flatMap((j) => {
							if (j.team !== job.team || j.job !== job.job) return [j];
							return j.keys.length > n ? [{ ...j, keys: j.keys.slice(n) }] : [];
						})
					}
		)
		.filter((l) => l.jobs.length);

/** The second word on an open job: "asked Riley", "Riley can't", or ''. */
export const openNote = (j: OpenJob): string =>
	j.asked ? `asked ${j.asked}` : j.no ? `${j.no} can't` : '';

/** "Riley", "Riley and Sam": first names, each once. */
export function firstNames(people: readonly string[]): string {
	const names = [...new Set(people.map((p) => p.trim().split(/\s+/)[0]).filter(Boolean))];
	return names.length > 1
		? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
		: (names[0] ?? '');
}
