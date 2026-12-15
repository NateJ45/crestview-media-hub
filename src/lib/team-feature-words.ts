// What each part of the hub is called on the Teams page, and which parts a team added in the hub may
// have switched on or off there (docs/TEAMS-AS-DATA-AUDIT.md, "What a hub-added team can and cannot
// do today"). Pure; `server/teams-manage.ts` refuses anything not in TEAM_SWITCHES.
//
// Left out on purpose: `base` (without it a team has no area at all), `youth` (the safeguarding
// fence), `chatmod` (reading every chat room, the audit's question 1), and the band, the choir and the
// orders of worship (one set of records with the Worship team's own menu, so a second team would get
// the power and no way in).
import { featuresOf, type Feature } from '#lib/team-features.js';

export interface TeamSwitch {
	feature: Feature;
	label: string;
	/** What members get, then what is shared with another team and so open to this team's leader. */
	hint: string;
}

export const TEAM_SWITCHES: readonly TeamSwitch[] = [
	{
		feature: 'seats',
		label: 'Rota',
		hint: 'Swaps, and the job list for its leader. It cannot have jobs of its own yet.'
	},
	{ feature: 'live', label: 'Live run', hint: 'Follow a service as it happens.' },
	{
		feature: 'booth',
		label: 'Gear and checklists',
		hint: 'See the gear, report a fault and use the Sunday checklists, as the AV Team does.'
	},
	{
		feature: 'shoots',
		label: 'Shoots',
		hint: 'The shoot board, shared with Creative. Its leader can change every shoot on it.'
	},
	{
		feature: 'studio',
		label: 'Brand kit, series prep and requests',
		hint: 'Shared with Creative. Its leader can change the brand kit, series prep, galleries, field cards and media requests.'
	},
	{
		feature: 'social',
		label: 'Social',
		hint: 'The social desk, video reviews and clips, shared with Creative. Its leader can change and approve all of them.'
	}
];

export const isTeamSwitch = (f: unknown): f is Feature =>
	TEAM_SWITCHES.some((s) => s.feature === f);

/** Every part by name, for the read-only list of a first team. */
const PART_WORDS: Record<Feature, string> = {
	base: 'Chat, news, events and people',
	shared: 'Services and galleries',
	core: 'Chat, guides and the directory',
	teamdesk: 'Its own people',
	ownteam: 'Its own news and events',
	seats: 'Rota',
	swaps: 'Swaps',
	services: 'Services and places',
	chatmod: 'Looking after the chat rooms',
	booth: 'Gear and checklists',
	live: 'Live run',
	worshiphome: 'Worship home and library',
	band: 'Band',
	bandview: 'Seeing the band rota',
	choir: 'Choir',
	orders: 'Orders of worship and worship guides',
	shoots: 'Shoots',
	studio: 'Brand kit, series prep and requests',
	social: 'Social',
	youth: 'Youth social'
};

/** The parts a team has now, in words. */
export const partsOf = (team: string): string[] => featuresOf(team).map((f) => PART_WORDS[f]);
