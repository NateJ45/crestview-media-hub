// Capability names in plain words, for "What this person sees" on the Roles screen and the
// person page. One line per capability in CAPABILITIES, grouped by area; the type makes a new
// capability fail the build until it has words (and capability-words.spec.ts checks the rest).
// Words say what the person can do, never who they are. No em-dashes: these show on screen.
import { CAPABILITY_NAMES, can, type AnyRole, type Capability } from '#lib/capabilities.js';

export const CAPABILITY_AREAS = [
	'Sundays and the team',
	'Academy and guides',
	'Worship',
	'Creative and social',
	'Running the rota',
	'Content and pages',
	'People and privacy',
	'The hub itself'
] as const;
export type CapabilityArea = (typeof CAPABILITY_AREAS)[number];

export const CAPABILITY_WORDS: Record<Capability, { area: CapabilityArea; words: string }> = {
	'team.enter': { area: 'Sundays and the team', words: 'Open My Sundays and the team area' },
	'swaps.use': { area: 'Sundays and the team', words: 'Offer a swap of their own jobs' },
	'recap.own': { area: 'Sundays and the team', words: 'Read their own part of the Sunday recap' },
	'thanks.receive': { area: 'Sundays and the team', words: 'See thanks sent to them' },
	'live.follow': { area: 'Sundays and the team', words: 'Follow the live Sunday run' },
	'gear.read': { area: 'Sundays and the team', words: 'See the equipment list and help cards' },
	'faults.report': { area: 'Sundays and the team', words: 'Report a fault' },
	'team.directory': { area: 'Sundays and the team', words: 'Open the team directory' },
	'notices.read': { area: 'Sundays and the team', words: 'Get notifications in the bell' },
	'tours.use': { area: 'Sundays and the team', words: 'Be shown tours and tips' },
	'feedback.send': { area: 'Sundays and the team', words: 'Send feedback about the hub' },
	'practice.play': { area: 'Sundays and the team', words: 'Play the practice drills' },

	'academy.guest': {
		area: 'Academy and guides',
		words: 'Open the Academy without being on the rota'
	},
	'courses.creative': { area: 'Academy and guides', words: 'Take the Creative team courses' },
	'guides.read': { area: 'Academy and guides', words: 'Read the guides' },
	'library.read': { area: 'Academy and guides', words: 'Browse the document library' },
	'guides.edit': { area: 'Academy and guides', words: 'Write and edit guides' },
	'guides.publish': { area: 'Academy and guides', words: 'Publish guides' },
	'library.manage': { area: 'Academy and guides', words: 'Add and archive library documents' },
	'training.edit': { area: 'Academy and guides', words: 'Write learning paths and courses' },
	'courses.review': { area: 'Academy and guides', words: 'Check course questions' },
	'checklists.edit': { area: 'Academy and guides', words: 'Edit the checklists' },
	'checklists.use': { area: 'Sundays and the team', words: 'Tick their own AV checklists' },

	'worship.enter': { area: 'Worship', words: 'Open the Worship workspace' },
	'worship.read': { area: 'Worship', words: 'Read the worship documents' },
	'worship.news': { area: 'Worship', words: 'Post worship news' },
	'worship.guides': { area: 'Worship', words: 'Edit the Band and booth guides' },
	'worship.manage': { area: 'Worship', words: 'Move, archive or re-read worship documents' },
	'worship.ai': { area: 'Worship', words: 'Switch the AI reader for orders on or off' },
	'order.edit': { area: 'Worship', words: 'Edit the usual order of service' },

	'shoots.read': { area: 'Creative and social', words: 'See the shoot board and claim a spot' },
	'shoots.manage': { area: 'Creative and social', words: 'Post and edit shoots' },
	'events.read': { area: 'Running the rota', words: "See your teams' events and take a place" },
	'events.manage': { area: 'Running the rota', words: "Add and staff your own team's events" },
	'events.all': { area: 'Running the rota', words: "Add and staff every team's events" },
	'social.read': { area: 'Creative and social', words: 'Use the social desk: ideas and posts' },
	'social.manage': {
		area: 'Creative and social',
		words: 'Mark posts as posted, move them to next week, edit the social lists'
	},
	'social.youth.make': { area: 'Creative and social', words: 'Make posts on the youth account' },
	'social.youth.approve': {
		area: 'Creative and social',
		words: 'Approve and post on the youth account'
	},
	'social.youth.oversee': {
		area: 'Creative and social',
		words: 'See the youth OK to post list and the term review'
	},
	'clips.approve': { area: 'Creative and social', words: "Give the preacher's OK on sermon clips" },

	'admin.enter': { area: 'Running the rota', words: 'Open the leaders area' },
	'rota.read': { area: 'Running the rota', words: 'See the rota, roster, training and setup' },
	'rota.edit': { area: 'Running the rota', words: 'Change the rota and sign off training' },
	'roster.edit': {
		area: 'Running the rota',
		words: 'Add people to the Roster and change their details'
	},
	'setup.edit': {
		area: 'Running the rota',
		words: 'Change service times, the swap date and special services'
	},
	'rota.draft': { area: 'Running the rota', words: 'Use the draft rota helper' },
	'swaps.approve': { area: 'Running the rota', words: 'Approve or turn down swaps' },
	'live.call': { area: 'Running the rota', words: 'Run the live Sunday: start, advance, end' },
	'recap.manage': { area: 'Running the rota', words: 'Make and publish the Sunday recap' },
	'thanks.give': { area: 'Running the rota', words: 'Send thanks to volunteers' },
	'meetings.edit': { area: 'Running the rota', words: 'Post team meetings and rehearsals' },
	'gear.manage': { area: 'Running the rota', words: 'Manage the equipment list' },
	'faults.manage': { area: 'Running the rota', words: 'Manage reported faults' },
	'panic.edit': { area: 'Running the rota', words: 'Write the help cards' },
	'staff.overview': { area: 'Running the rota', words: 'See the church overview of this Sunday' },
	'report.read': { area: 'Running the rota', words: 'Read the report' },
	'health.read': { area: 'Running the rota', words: 'See rota health' },
	'tours.counts': { area: 'Running the rota', words: 'See how many people finished each tour' },

	'settings.edit': { area: 'Content and pages', words: 'Change Hub settings' },
	'pages.edit': { area: 'Content and pages', words: 'Edit the public pages' },
	'pages.publish': { area: 'Content and pages', words: 'Publish public pages' },
	'pages.publish.home': { area: 'Content and pages', words: 'Publish the home page' },
	'privacy.publish': { area: 'Content and pages', words: 'Publish or take down the privacy page' },
	'content.list': { area: 'Content and pages', words: 'Open All content, for what they may edit' },
	'media.upload': { area: 'Content and pages', words: 'Add pictures and videos' },
	'glossary.edit': {
		area: 'Content and pages',
		words: 'Write the glossary: the underlined words and what they mean'
	},
	'verses.edit': { area: 'Content and pages', words: 'Choose the daily verses on My Sundays' },
	'staff.edit': {
		area: 'Content and pages',
		words: 'Edit the church staff list in the team directory'
	},
	'news.edit': { area: 'Content and pages', words: 'Post team news' },
	'news.write': { area: 'Content and pages', words: 'Open the team news editor' },
	'creative.news': { area: 'Creative and social', words: 'Post Creative team news' },
	'emails.edit': { area: 'Content and pages', words: 'Change the words of the short emails' },
	'firstSunday.edit': { area: 'Content and pages', words: 'Write the First Sunday pack' },

	'enquiries.read': { area: 'People and privacy', words: 'Read Try a Sunday enquiries' },
	'newcomers.manage': {
		area: 'People and privacy',
		words: 'Plan first Sundays and see New people'
	},
	'minors.read': {
		area: 'People and privacy',
		words: 'See the under-18 records and guardian details'
	},
	'minors.manage': { area: 'People and privacy', words: 'Change the under-18 records' },
	'profiles.moderate': { area: 'People and privacy', words: 'Hide a member picture or words' },
	'feedback.triage': { area: 'People and privacy', words: 'Read and sort feedback' },
	'roles.manage': { area: 'People and privacy', words: 'Give roles and set teams' },
	'teams.lead': { area: 'People and privacy', words: 'Add and remove members of their own team' },

	'push.manage': { area: 'The hub itself', words: 'Switch phone notifications on or off' },
	'search.manage': { area: 'The hub itself', words: 'Manage search and reindex' },
	'search.ai': { area: 'The hub itself', words: 'Switch the search AI features on or off' }
};

export interface CanGroup {
	area: CapabilityArea;
	items: { key: Capability; words: string }[];
}

/** The plain list of what these roles let someone do, grouped by area, in the area order. */
export function canWords(roles: readonly AnyRole[]): CanGroup[] {
	return CAPABILITY_AREAS.map((area) => ({
		area,
		items: CAPABILITY_NAMES.filter((k) => CAPABILITY_WORDS[k].area === area && can(roles, k)).map(
			(key) => ({ key, words: CAPABILITY_WORDS[key].words })
		)
	})).filter((g) => g.items.length);
}
