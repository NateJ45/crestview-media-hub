// A leader writing down an answer somebody gave them, by phone or in the hallway
// (docs/REFERENCE.md "Recorded answers"): the words that say what a "can't" does and who is told,
// before the press. Pure; the writes are server/recorded-answers.ts.
import type { CardTeam } from '#lib/service-page.js';

/** What a leader sees beside an answer, and what recording one would do. Leaders of that team only. */
export interface RecordInfo {
	/** The leader who wrote the live answer down, by first name. Absent: the person said it. */
	by?: string;
	/** Why they can't, when they told the worship leaders. */
	reason?: string;
	/** Who they thought could do it instead. */
	suggested?: string;
	/** Who hears of a "can't" ("The worship leaders get an email..."). */
	told: string;
	/** The viewer's own place: answered as themselves, never recorded. */
	own?: boolean;
}

/** Everything a "can't" does, in full, before it is recorded. */
export function cantDoes(name: string, kind: 'rota' | 'own' | 'band' | 'choir', told: string) {
	if (kind === 'choir') return 'Nobody is messaged about it.';
	const does = {
		rota: `This takes ${name} off every job they have on this service and marks them away.`,
		own: `This leaves ${name}'s place open.`,
		band: `The place stays ${name}'s until a worship leader puts someone else on it.`
	}[kind];
	return [does, told, `${name} is not messaged.`].filter(Boolean).join(' ');
}

const SEES = 'in the hub and on their phones';

/** Who is told of a "can't" for these teams' places, with the emails that are switched on now. */
export function cantTold(
	teams: readonly CardTeam[],
	mail: { av: boolean; creative: boolean; band: boolean }
): string {
	if (teams.includes('band'))
		return `The worship leaders ${mail.band ? 'get an email and ' : ''}see it ${SEES}.`;
	const desk = teams.some((t) => t === 'av' || t === 'creative');
	if (!desk) return `The team's leaders see it ${SEES}.`;
	const creative = teams.includes('creative');
	const emailed = [mail.av ? 'AV leaders' : '', creative && mail.creative ? 'Creative leads' : '']
		.filter(Boolean)
		.join(' and the ');
	const all = creative
		? teams.includes('av')
			? 'AV and Creative leaders'
			: 'Creative leads'
		: 'AV leaders';
	return [`The ${all} see it ${SEES}.`, emailed ? `The ${emailed} also get an email.` : '']
		.filter(Boolean)
		.join(' ');
}
