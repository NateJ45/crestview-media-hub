// Who to ask about a place on a date (docs/REFERENCE.md "Who to ask about a place"): read only when
// somebody who may not fill it presses it. It says whether they could take it themselves, who leads
// that team, and how they may write to them here. First names only: never an address, a candidate,
// or what anybody answered.
import { can } from '#lib/capabilities.js';
import type { PlaceHelp } from '#lib/place-help.js';
import { NOT_NEEDED, personIn, slotTeam, type SlotKey } from '#lib/slots.js';
import { leaderWays, type ChatViewer } from './chat.js';
import { teamLeadPids } from './chat-people.js';
import { servicesInRange } from './db.js';
import { teamLeadNames, type ReplyTeam } from './reply-to.js';
import type { ServiceViewer } from './service-page/context.js';
import { openPart } from './service-page/your-part.js';

export interface PlaceAsked {
	date: string;
	today: string;
	/** The card's team: `av`, `creative`, `band`, or the key of a team added in the hub. */
	team: string;
	/** The rota row and seat of a name that was pressed; '' for an open place. */
	row: string;
	seat: string;
}

export async function placeHelp(
	db: D1Database,
	viewer: ServiceViewer,
	chat: ChatViewer,
	at: PlaceAsked,
	salt: string
): Promise<PlaceHelp> {
	const team: ReplyTeam = at.team === 'band' ? 'worship' : at.team;
	const [lead, open, ways, profile] = await Promise.all([
		teamLeadNames(db, team, viewer.rota),
		at.seat ? [] : openPart(db, viewer, at),
		viewer.acting ? { ask: false, direct: false } : leaderWays(db, chat),
		at.seat ? profileOf(db, viewer, at) : ''
	]);
	return {
		leaders: lead.names,
		led: lead.led,
		take: open.filter((j) => slotTeam(j.slot) === at.team),
		ask: ways.ask,
		direct: ways.direct ? await teamLeadPids(db, chat, salt, team) : [],
		profile
	};
}

/** Whoever is on that seat now, as a link to their page; '' where the viewer may not open People. */
async function profileOf(db: D1Database, viewer: ServiceViewer, at: PlaceAsked): Promise<string> {
	if (!can(viewer.roles, 'team.directory') || at.team === 'band') return '';
	const row = (await servicesInRange(db, at.date, at.date)).find((s) => s.id === at.row);
	const on = row ? personIn(row, at.seat as SlotKey) : '';
	return on && on !== NOT_NEEDED ? `/my/team/people?who=${encodeURIComponent(on)}` : '';
}
