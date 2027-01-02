// What search opens by its own name besides pages, people and guides: a job, and a setting. One list
// for both searches, the quick one (Control K, server/search-sources.ts) and the full one
// (server/search/indexers.ts). A new group in Settings, or a new card or switch on Switches, gets its
// line here: places.spec.ts reads those pages and names whatever is missing.
import type { Capability } from '#lib/capabilities.js';
import { TEAM_LABELS } from '#lib/teams.js';

export interface Place {
	href: string;
	/** The heading it has on the page it opens. */
	title: string;
	/** Where that is, for the small line under the title. */
	where: string;
	text: string;
	/** Other words people type for it, never shown. */
	words: string;
	/** Who may open it. A job asks for more: see `jobPlace`. */
	cap: Capability;
}

/** A job: its panel on People. Only for whoever leads its team, which the caller checks. */
export function jobPlace(job: { key: string; team: string; name: string }): Place {
	const team = TEAM_LABELS[job.team] ?? job.team;
	return {
		href: `/my/team/people?team=${encodeURIComponent(job.team)}&open=${encodeURIComponent(job.key)}`,
		title: job.name,
		where: `${team} job`,
		text: 'Who can do it, who is learning it, its name and its arrival time.',
		words: `${job.name} job ${team}`,
		cap: 'guides.read'
	};
}

/** The two forms on People, open as they land. Only for whoever leads the team, like a job. */
export const addPlaces = (team: string): [Place, Place] => {
	const people = `/my/team/people?team=${encodeURIComponent(team)}`;
	const row = (param: string, title: string, text: string, words: string): Place => ({
		href: `${people}&${param}=1`,
		title,
		where: `People, ${TEAM_LABELS[team] ?? team}`,
		text,
		words,
		cap: 'guides.read'
	});
	return [
		row(
			'add',
			'Add a person',
			'Their name, email and what they can do.',
			'new person volunteer team'
		),
		row('newjob', 'Add a job', 'It needs only a name.', 'new job role position')
	];
};

const mine = (
	id: string,
	title: string,
	text: string,
	words: string,
	cap: Capability = 'guides.read'
): Place => ({ href: `/my/settings#${id}`, title, where: 'Settings', text, words, cap });

/** The groups of a person's own Settings. Linked children stay out: only a guardian has them. */
export const MY_SETTINGS: readonly Place[] = [
	mine(
		'look',
		'Look',
		'Dark or light, and how big the words are.',
		'appearance theme dark light mode colors text size large compact font bigger smaller'
	),
	mine(
		'email',
		'Email',
		'Which emails the hub sends you.',
		'emails weekly schedule unsubscribe stop turn off',
		'team.enter'
	),
	mine(
		'notifications',
		'Notifications',
		'What the bell and your phone tell you, and when they stay quiet.',
		'alerts notices bell phone push buzz sound wake night quiet hours mute silence turn off',
		'notices.read'
	),
	mine(
		'phone',
		'Your devices',
		'The hub as an app, your passkey, and signing out of other devices.',
		'install app home screen passkey fingerprint face sign log out lost phone signed in device'
	),
	mine(
		'calendar',
		'Calendar',
		'Your Sundays in your own calendar app.',
		'calendar feed subscribe google apple outlook reminder link',
		'team.enter'
	),
	mine(
		'tips',
		'Tips and first steps',
		'The small tips, the tours and your first steps.',
		'tour tours tutorial show me around hints help getting started'
	)
];

const links = (id: string, title: string, text: string, words: string): Place => ({
	href: `/admin/switches?show=links#${id}`,
	title,
	where: 'Switches, Links and checks',
	text,
	words,
	cap: 'settings.edit'
});
const card = (
	id: string,
	title: string,
	text: string,
	words: string,
	cap: Capability = 'search.manage'
): Place => ({ href: `/admin/switches#${id}`, title, where: 'Switches', text, words, cap });

/** The cards of Switches, each found by its own name and by every switch and field on it. */
export const SWITCH_PLACES: readonly Place[] = [
	links(
		'hs-watch',
		'Watch page',
		'The live stream and the latest sermons on the Watch page.',
		'embed address live stream player video subsplash feed sermons'
	),
	links(
		'hs-leads',
		'Leaders the public pages name',
		'Whose names the public pages tell people to find.',
		'creative team leads worship leaders names'
	),
	links(
		'hs-faces',
		'Who to look for',
		'The faces a first-timer sees before their first Sunday.',
		'faces pictures leaders first sunday'
	),
	links(
		'hs-team-chat',
		'Team chat',
		'Chat, direct messages, voice rooms and the helpers, each with its own switch.',
		'include under-18s gif search direct messages voice rooms voice minutes a month rooms that make themselves ai helpers ai spend a day (cents) ai requests a person a day'
	),
	links(
		'hs-teams',
		'Teams and cover',
		'How teams show in the menu, and how somebody is found for an open job.',
		'youth account team focus ask in turn hours each person gets worship band when an order change is late'
	),
	links(
		'hs-marks',
		'Checked at the booth',
		'What still says "Being checked" until somebody has tried it.',
		'being checked sound desk trainer slides trainer stream trainer the usual order of service'
	),
	card(
		'phones',
		'Phone notices',
		'The buzz on a phone for things that need somebody.',
		'push alerts notifications test send me a test send me one of each'
	),
	card(
		'sheet',
		'Emails and forms',
		'Whether the short emails and the forms in the hub are on.',
		'short emails forms in the hub check-in'
	),
	card(
		'search',
		'Search',
		'What search may use, and rebuilding its list.',
		'read words out of pictures and scans search by meaning ask the hub let answers search the web speak a search rebuild the search list reindex'
	),
	card(
		'booth',
		'Booth',
		"The I'm here button, and the booth computer's link.",
		"i'm here at the booth obs propresenter and the desk"
	),
	card(
		'worship',
		'Worship orders',
		"How the planner's orders of worship are read.",
		'planning center ai reader read every file again',
		'worship.manage'
	),
	card(
		'worship-nodate',
		'Files on a date with no service',
		'Worship files that no service page shows, to move or archive.',
		'lost missing worship files wrong date',
		'worship.manage'
	)
];
