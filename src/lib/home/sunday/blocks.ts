// Sunday mode's block choice: given the phase (from `homePhase`) and who is looking, which
// blocks the home leads with and in what order. Pure, so the persona-by-phase table is a test.
// The plan's "Different for each person on the day" (docs/TEAMS-PLAN.md):
//   duty        a slot today: their station first in every phase (Creative jobs add the shoot)
//   team        on a team, off duty: who is on, the stream, the order; no checklist, no "I'm here"
//   social      the desk's cards for today and the clips to mark later
//   coordinator gaps, confirmations, arrivals (switch on), the live run, then their own job
//   stream-only youth and anyone with no team: the stream link
import type { Persona } from '../types.js';
import type { HomePhase } from '#lib/service-day.js';
import type { SundayBlock, SundayData, SundayView, SundayWho } from './types.js';

export type SundayPhase = Exclude<HomePhase, 'none'>;

export function sundayWho(data: SundayData, persona: Persona): SundayWho {
	if (persona === 'coordinator') return 'coordinator';
	if (data.jobs.length) return 'duty';
	if (persona === 'social') return 'social';
	if (persona === 'youth' || persona === 'other') return 'stream-only';
	return 'team';
}

/** A Photo or Video job on the day: the shoot (or its starting shots) rides under the station. */
export const creativeDuty = (data: SundayData): boolean =>
	data.jobs.some((j) => j.tone === 'photo' || j.tone === 'video');

function coordinatorBlock(data: SundayData): SundayBlock {
	return {
		type: 'coordinator',
		gaps: data.services.reduce((n, s) => n + s.open, 0),
		confirmed: {
			yes: data.services.reduce((n, s) => n + s.confirmed, 0),
			of: data.services.reduce((n, s) => n + s.people.length, 0)
		},
		arrivals: data.arrivals,
		run: data.run
	};
}

/** The blocks for one phase, in order. Empty = nothing to say (the card is not drawn). */
export function sundayBlocks(who: SundayWho, phase: SundayPhase, data: SundayData): SundayBlock[] {
	const station = (compact: boolean): SundayBlock => ({
		type: 'station',
		jobs: data.jobs,
		compact,
		checklist: data.checklist,
		orderIn: compact || who !== 'duty' ? null : data.orderIn
	});
	const stream: SundayBlock = { type: 'stream', stream: data.stream };
	const whoBlock: SundayBlock = { type: 'who', services: data.services };
	const order: SundayBlock = { type: 'order', orderIn: data.orderIn };
	const after: SundayBlock[] =
		data.served || data.thanks > 0 || data.recap
			? [{ type: 'after', served: data.served, thanks: data.thanks, recap: data.recap }]
			: [];
	const mine = data.jobs.length > 0;

	if (phase === 'eve') {
		// "No other change to home": only someone with a job tomorrow gets the calm card.
		return mine
			? [{ type: 'tomorrow', jobs: data.jobs, confirmed: data.confirmed, orderIn: data.orderIn }]
			: [];
	}
	if (phase === 'after') return who === 'stream-only' ? [] : after;

	switch (who) {
		case 'duty':
			return phase === 'arrive'
				? [
						station(false),
						...(creativeDuty(data)
							? [{ type: 'shoot', shoot: data.shoot, shots: data.shots } as SundayBlock]
							: []),
						whoBlock
					]
				: [station(true), { type: 'follow', run: data.run }, { type: 'help' }];
		case 'team':
			return phase === 'arrive' ? [whoBlock, stream, order] : [stream, whoBlock];
		case 'social':
			return phase === 'arrive'
				? [{ type: 'desk', posts: data.desk, clips: data.clips }, whoBlock, stream]
				: [stream, whoBlock];
		case 'coordinator':
			return [coordinatorBlock(data), ...(mine ? [station(phase === 'during')] : [])];
		case 'stream-only':
			return [stream];
	}
}

export function sundayView(
	persona: Persona,
	phase: SundayPhase,
	data: SundayData
): SundayView | null {
	const who = sundayWho(data, persona);
	const blocks = sundayBlocks(who, phase, data);
	if (!blocks.length) return null;
	return { kind: 'sunday', phase, who, duty: data.jobs.length > 0, blocks };
}
