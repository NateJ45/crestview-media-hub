// Capability names in plain words, for "What this person sees" on the Roles screen and the
// person page. One line per capability in CAPABILITIES, grouped by area; the type makes a new
// capability fail the build until it has words (and capability-words.spec.ts checks the rest).
// Words say what the person can do, never who they are. No em-dashes: these show on screen.
import {
	CAPABILITIES,
	CAPABILITY_NAMES,
	can,
	type AnyRole,
	type Capability
} from '#lib/capabilities.js';
import type { AdminGroupKey } from '#lib/admin-nav.js';

export const CAPABILITY_AREAS = [
	'Sundays and the team',
	'Academy and guides',
	'Worship',
	'Creative and social',
	'Running the schedule',
	'Content and pages',
	'People and privacy',
	'The hub itself'
] as const;
export type CapabilityArea = (typeof CAPABILITY_AREAS)[number];

const BASE: Record<Capability, { area: CapabilityArea; words: string }> = {
	'team.enter': { area: 'Sundays and the team', words: 'Open My Schedule and the team area' },
	'swaps.use': { area: 'Sundays and the team', words: 'Offer a swap of their own jobs' },
	'recap.own': { area: 'Sundays and the team', words: 'Read their own part of the Sunday recap' },
	'thanks.receive': { area: 'Sundays and the team', words: 'See thanks sent to them' },
	'service.read': {
		area: 'Sundays and the team',
		words: 'Open the service page for a date: who is on, the order, the times'
	},
	'live.follow': { area: 'Sundays and the team', words: 'Follow the live Sunday run' },
	'gear.read': {
		area: 'Sundays and the team',
		words: 'See the equipment list and help cards, mark upkeep done, and vote on the wishlist'
	},
	'faults.report': { area: 'Sundays and the team', words: 'Report a fault' },
	'todos.read': { area: 'Sundays and the team', words: 'Use the team to-do list' },
	'todos.manage': { area: 'Sundays and the team', words: 'Hand out to-dos and set up routines' },
	'team.directory': { area: 'Sundays and the team', words: 'Open the team directory' },
	'news.read': { area: 'Sundays and the team', words: 'Read team news' },
	'insights.read': {
		area: 'Sundays and the team',
		words: 'See your own numbers and the team year'
	},
	'notices.read': { area: 'Sundays and the team', words: 'Get notifications in the bell' },
	'tours.use': { area: 'Sundays and the team', words: 'Be shown tours and tips' },
	'feedback.send': { area: 'Sundays and the team', words: 'Send feedback about the hub' },
	'practice.play': { area: 'Sundays and the team', words: 'Play the practice drills' },

	'academy.guest': {
		area: 'Academy and guides',
		words: 'Open the Academy without being on the schedule'
	},
	'courses.creative': { area: 'Academy and guides', words: 'Take the Creative team courses' },
	'guides.read': { area: 'Academy and guides', words: 'Read the guides' },
	'library.read': { area: 'Academy and guides', words: 'Browse the document library' },
	'guides.edit': { area: 'Academy and guides', words: 'Write and edit guides' },
	'guides.publish': { area: 'Academy and guides', words: 'Publish guides' },
	'library.manage': { area: 'Academy and guides', words: 'Add and archive library documents' },
	'training.edit': { area: 'Academy and guides', words: 'Write learning paths and courses' },
	'learning.assign': { area: 'Academy and guides', words: 'Give learning to people' },
	'courses.review': { area: 'Academy and guides', words: 'Check course questions' },
	'checklists.edit': { area: 'Academy and guides', words: 'Edit the checklists' },
	'checklists.use': { area: 'Sundays and the team', words: 'Tick their own AV checklists' },

	'worship.enter': { area: 'Worship', words: 'Open the Worship workspace' },
	'worship.read': { area: 'Worship', words: 'Read the worship documents' },
	'team.news': { area: 'Worship', words: "Post their own team's news" },
	'worship.guides': { area: 'Worship', words: 'Edit the Band and booth guides' },
	'band.read': { area: 'Worship', words: 'See the band schedule' },
	'music.read': { area: 'Worship', words: 'Open the charts and recordings on a service' },
	'band.manage': { area: 'Worship', words: 'Run the band schedule' },
	'band.people': { area: 'Worship', words: 'Add and change band people' },
	'band.enquiries': {
		area: 'Worship',
		words: 'Read the band and choir sign-ups, and add them'
	},
	'choir.manage': { area: 'Worship', words: 'Keep the choir list' },
	'worship.desk': { area: 'Worship', words: 'Find the worship documents among the leader pages' },
	'worship.manage': { area: 'Worship', words: 'Add, move, archive or re-read worship documents' },
	'worship.ai': { area: 'Worship', words: 'Switch the AI reader for orders on or off' },
	'worship.planning': { area: 'Worship', words: 'Switch Planning Center plans on or off' },
	'order.edit': { area: 'Worship', words: 'Edit the usual order of service' },

	'shoots.read': { area: 'Creative and social', words: 'See the shoot board' },
	'shoots.claim': { area: 'Creative and social', words: 'Take a spot on a shoot' },
	'shoots.manage': { area: 'Creative and social', words: 'Post and edit shoots' },
	'prep.read': { area: 'Creative and social', words: 'See the sermon series calendar' },
	'prep.manage': {
		area: 'Creative and social',
		words: 'Plan sermon series and tick off what we need for a Sunday'
	},
	'loop.view': {
		area: 'Creative and social',
		words: 'Open the announcement loop on the projector'
	},
	'loop.manage': { area: 'Creative and social', words: 'Add, order and end announcement slides' },
	'brand.read': {
		area: 'Creative and social',
		words: 'Open the brand kit: logos, colours, fonts and templates'
	},
	'brand.edit': { area: 'Creative and social', words: 'Edit the brand kit and upload its files' },
	'galleries.read': {
		area: 'Creative and social',
		words: 'Open the picture galleries shared with you'
	},
	'galleries.manage': {
		area: 'Creative and social',
		words: 'Make picture galleries, choose who sees them and share a link'
	},
	'requests.send': { area: 'Creative and social', words: 'Ask the Media Team for work' },
	'requests.manage': { area: 'Creative and social', words: 'Run the media requests board' },
	'fieldcards.edit': {
		area: 'Creative and social',
		words: 'Edit the Photo and Video field cards'
	},
	'events.read': { area: 'Running the schedule', words: "See your teams' events and take a place" },
	'events.manage': { area: 'Running the schedule', words: "Add and staff your own team's events" },
	'events.all': { area: 'Running the schedule', words: "Add and staff every team's events" },
	'events.view.all': { area: 'Running the schedule', words: "See every team's events" },
	'chat.read': { area: 'Sundays and the team', words: 'Read the team chat you are in' },
	'chat.post': {
		area: 'Sundays and the team',
		words: 'Write in the team chat and take down your own messages'
	},
	'chat.react': { area: 'Sundays and the team', words: 'React to messages in the team chat' },
	'chat.rooms.manage': {
		area: 'Sundays and the team',
		words: 'Make and tidy their own team’s chat rooms'
	},
	'chat.moderate': { area: 'Sundays and the team', words: 'Hide chat messages and handle reports' },
	'chat.oversee': {
		area: 'Sundays and the team',
		words: 'Read every chat room, including messages taken down'
	},
	'chat.voice': {
		area: 'Sundays and the team',
		words: 'Join voice calls in the chat rooms they can read'
	},
	'chat.ai': {
		area: 'Sundays and the team',
		words: 'Ask the hub AI helpers in chat when they want an answer or a catch-up'
	},
	'chat.ai.draft': {
		area: 'Sundays and the team',
		words: 'Have the AI draft a guide from a thread, or a brief for an event or shoot'
	},
	'social.read': { area: 'Creative and social', words: 'Use the social desk: ideas and posts' },
	'social.manage': {
		area: 'Creative and social',
		words: 'Mark posts as posted, move them to next week, edit the social lists'
	},
	'reviews.read': {
		area: 'Creative and social',
		words: 'Watch videos in review, upload one and comment on a moment'
	},
	'reviews.approve': { area: 'Creative and social', words: 'Approve a video or ask for changes' },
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

	'admin.enter': { area: 'Running the schedule', words: 'Open the leaders area' },
	'rota.read': { area: 'Running the schedule', words: 'See the rota, roster, training and setup' },
	'rota.edit': { area: 'Running the schedule', words: 'Change the rota and sign off training' },
	'mail.problems': {
		area: 'Running the schedule',
		words: "See whose email address isn't reaching them, and mark it fixed"
	},
	'roster.edit': {
		area: 'Running the schedule',
		words: 'Add people and change their details'
	},
	'setup.edit': {
		area: 'Running the schedule',
		words: 'Change service times and the swap date'
	},
	'services.read': { area: 'Running the schedule', words: 'See the services and places' },
	'jobs.manage': { area: 'Running the schedule', words: "Change their own team's job list" },
	'services.edit': {
		area: 'Running the schedule',
		words: 'Keep places, service names and livestream, and add special services'
	},
	'rota.draft': { area: 'Running the schedule', words: 'Use Suggestions on Many weeks' },
	'swaps.approve': { area: 'Running the schedule', words: 'Approve or turn down swaps' },
	'live.call': { area: 'Running the schedule', words: 'Run the live Sunday: start, advance, end' },
	'stage.send': {
		area: 'Running the schedule',
		words: 'Send a short message to the stage display, and clear it'
	},
	'booth.status': { area: 'Sundays and the team', words: 'See whether the booth is ready' },
	'captions.run': { area: 'Running the schedule', words: 'Run live captions from the booth' },
	'captions.switch': { area: 'Running the schedule', words: 'Switch live captions on or off' },
	'captions.transcripts': {
		area: 'Running the schedule',
		words: 'Read the caption transcripts a leader kept'
	},
	'recap.manage': { area: 'Running the schedule', words: 'Make and publish the Sunday recap' },
	'thanks.give': { area: 'Running the schedule', words: 'Send thanks to volunteers' },
	'meetings.edit': { area: 'Running the schedule', words: 'Post team meetings and rehearsals' },
	'gear.manage': {
		area: 'Running the schedule',
		words: 'Manage the equipment list, the upkeep schedule and the wishlist status'
	},
	'faults.manage': { area: 'Running the schedule', words: 'Manage reported faults' },
	'panic.edit': { area: 'Running the schedule', words: 'Write the help cards' },
	'songs.manage': { area: 'Running the schedule', words: 'Keep the song log for CCLI reporting' },
	'licences.manage': {
		area: 'Running the schedule',
		words: 'Keep the list of licences and renewals'
	},
	'staff.overview': {
		area: 'Running the schedule',
		words: 'See the church overview of this Sunday'
	},
	'report.read': { area: 'Running the schedule', words: 'Read the report' },
	'health.read': { area: 'Running the schedule', words: 'See rota health' },
	'stream.read': { area: 'Running the schedule', words: 'See how the livestream did' },
	'stream.edit': { area: 'Running the schedule', words: 'Type in the livestream numbers' },
	'tours.counts': { area: 'Running the schedule', words: 'See how many people finished each tour' },

	'settings.edit': { area: 'Content and pages', words: 'Change Links and checks' },
	'settings.safeguarding': {
		area: 'Content and pages',
		words: 'Turn the Youth account and Team focus on or off'
	},
	'pages.edit': { area: 'Content and pages', words: 'Edit the public pages' },
	'pages.publish': { area: 'Content and pages', words: 'Publish public pages' },
	'pages.publish.home': { area: 'Content and pages', words: 'Publish the home page' },
	'privacy.publish': { area: 'Content and pages', words: 'Publish or take down the privacy page' },
	'content.list': {
		area: 'Content and pages',
		words: 'Open Website and words, for what they may edit'
	},
	'media.upload': { area: 'Content and pages', words: 'Add pictures and videos' },
	'glossary.edit': {
		area: 'Content and pages',
		words: 'Write the glossary: the underlined words and what they mean'
	},
	'verses.edit': { area: 'Content and pages', words: 'Choose the daily verses on My Schedule' },
	'staff.edit': {
		area: 'Content and pages',
		words: 'Edit the church staff list in the team directory'
	},
	'news.edit': { area: 'Content and pages', words: 'Post team news' },
	'news.write': { area: 'Content and pages', words: 'Open the team news editor' },
	'emails.edit': { area: 'Content and pages', words: 'Change the words of the short emails' },
	'emails.manage': {
		area: 'Content and pages',
		words: 'Control the hub emails: words, send times, on or off, send now'
	},
	'firstSunday.edit': { area: 'Content and pages', words: 'Write the First Sunday pack' },

	'enquiries.read': {
		area: 'People and privacy',
		words: 'Read and answer the sign-ups from the website'
	},
	'newcomers.manage': {
		area: 'People and privacy',
		words: 'Plan first Sundays and see New people'
	},
	'minors.read': {
		area: 'People and privacy',
		words: 'See the under-18 records and guardian details'
	},
	'minors.manage': { area: 'People and privacy', words: 'Change the under-18 records' },
	'guardians.manage': {
		area: 'People and privacy',
		words: 'Say yes to a guardian linking a child, and end a link'
	},
	'safeguarding.manage': {
		area: 'People and privacy',
		words: 'Keep training dates for people who serve with under-18s'
	},
	'profiles.moderate': { area: 'People and privacy', words: 'Hide a member picture or words' },
	'feedback.triage': { area: 'People and privacy', words: 'Read and sort feedback' },
	'roles.manage': { area: 'People and privacy', words: 'Give roles and set teams' },
	'teams.lead': { area: 'People and privacy', words: 'Add and remove members of their own team' },
	'teams.manage': { area: 'The hub itself', words: 'Add, rename, retire and bring back a team' },

	'push.manage': { area: 'The hub itself', words: 'Switch phone notifications on or off' },
	'search.manage': { area: 'The hub itself', words: 'Manage search and reindex' },
	'search.ai': { area: 'The hub itself', words: 'Switch the search AI features on or off' },
	'integrations.manage': { area: 'The hub itself', words: 'Switch the booth links on or off' }
};

/** The admin destinations (admin-nav.ts) plus the team side (My Sundays and its pages). */
export type CapabilityGroup = AdminGroupKey | 'team' | 'schedule';

const EXTRA: Record<Capability, CapabilityExtra> = {
	'team.enter': { sees: ['My Schedule'], group: 'team' },
	'admin.enter': { sees: ['the leaders area'], group: 'today', quiet: true },
	'worship.enter': { sees: ['the Worship area'], group: 'team' },
	'academy.guest': { sees: ['the Academy'], group: 'academy' },
	'courses.creative': { sees: ['the Creative courses'], group: 'academy' },
	'rota.read': {
		sees: ['the schedule', 'training marks'],
		group: 'schedule',
		private: true,
		cannot: ['contact details', 'away dates', 'the roster']
	},
	'rota.edit': { sees: ['rota changes'], group: 'schedule' },
	'mail.problems': { sees: ['email problems'], group: 'people' },
	'roster.edit': {
		sees: ['roster changes'],
		group: 'people',
		private: true,
		cannot: ['the roster']
	},
	'setup.edit': { sees: ['service times'], group: 'setup' },
	'services.read': { sees: ['services and places'], group: 'setup' },
	'services.edit': { sees: ['services and places'], group: 'setup', quiet: true },
	'jobs.manage': { sees: ['the job lists'], group: 'setup', quiet: true },
	'enquiries.read': {
		sees: ['sign-ups'],
		group: 'people',
		private: true,
		cannot: ['contact details']
	},
	'report.read': { sees: ['the report'], group: 'insights' },
	'health.read': { sees: ['rota health'], group: 'insights' },
	'stream.read': { sees: ['the stream report'], group: 'insights' },
	'stream.edit': { sees: ['the stream numbers'], group: 'insights' },
	'staff.overview': { sees: ['this Sunday', 'the gaps', 'training counts'], group: 'today' },
	'guides.read': { sees: ['the guides'], group: 'academy' },
	'guides.edit': { sees: ['writing guides'], group: 'content' },
	'guides.publish': { sees: ['publishing guides'], group: 'content' },
	'checklists.edit': { sees: ['writing checklists'], group: 'content' },
	'checklists.use': { sees: ['the Sunday checklists'], group: 'team' },
	'settings.edit': { sees: ['hub settings'], group: 'content' },
	'settings.safeguarding': {
		sees: ['the Youth account and Team focus switches'],
		group: 'content'
	},
	'order.edit': { sees: ['the usual order of service'], group: 'content' },
	'pages.edit': { sees: ['the public pages'], group: 'content' },
	'content.list': { sees: ['the content list'], group: 'content', quiet: true },
	'pages.publish': { sees: ['publishing pages'], group: 'content' },
	'pages.publish.home': { sees: ['publishing the home page'], group: 'content' },
	'privacy.publish': { sees: ['publishing the privacy page'], group: 'content' },
	'media.upload': { sees: ['the media library'], group: 'content' },
	'training.edit': { sees: ['learning paths'], group: 'academy' },
	'learning.assign': { sees: ['giving learning to people'], group: 'academy' },
	'glossary.edit': { sees: ['the glossary'], group: 'content' },
	'verses.edit': { sees: ['the daily verses'], group: 'content' },
	'staff.edit': { sees: ['the church staff list'], group: 'content' },
	'courses.review': { sees: ['checking course questions'], group: 'academy' },
	'worship.read': { sees: ['the worship documents'], group: 'team' },
	'worship.ai': { sees: ['the worship AI switch'], group: 'setup' },
	'worship.planning': { sees: ['the Planning Center switch'], group: 'setup' },
	'team.news': { sees: ['team news'], group: 'content' },
	'worship.guides': { sees: ['the Band and booth guides'], group: 'content' },
	'band.read': { sees: ['the band rota'], group: 'team' },
	'music.read': { sees: ['charts and recordings on a service'], group: 'team' },
	'band.manage': { sees: ['the band rota and setlists'], group: 'schedule' },
	'band.people': {
		sees: ['band people'],
		group: 'people',
		private: true,
		cannot: ['band people']
	},
	'band.enquiries': { sees: ['band and choir sign-ups'], group: 'people' },
	'choir.manage': { sees: ['the choir list'], group: 'people' },
	'worship.desk': { sees: ['the worship files'], group: 'schedule' },
	'worship.manage': { sees: ['moving worship documents'], group: 'schedule' },
	'news.write': { sees: ['team news'], group: 'content' },
	'news.edit': { sees: ['news for every team'], group: 'content' },
	'emails.edit': { sees: ['the words of the short emails'], group: 'content' },
	'emails.manage': { sees: ['the email controls'], group: 'content' },
	'shoots.read': { sees: ['the shoot board'], group: 'team' },
	'shoots.claim': { sees: ['taking a spot on a shoot'], group: 'team' },
	'shoots.manage': { sees: ['posting shoots'], group: 'schedule' },
	'prep.read': { sees: ['the sermon series calendar'], group: 'team' },
	'prep.manage': { sees: ['Sunday prep'], group: 'schedule' },
	'loop.view': { sees: ['the announcement loop'], group: 'team' },
	'loop.manage': { sees: ['the announcement slides'], group: 'content' },
	'brand.read': { sees: ['the brand kit'], group: 'team' },
	'brand.edit': { sees: ['editing the brand kit'], group: 'content' },
	'galleries.read': { sees: ['shared galleries'], group: 'team' },
	'galleries.manage': { sees: ['making galleries'], group: 'content' },
	'requests.send': { sees: ['asking the Media Team for work'], group: 'team' },
	'requests.manage': { sees: ['the media requests board'], group: 'today' },
	'fieldcards.edit': { sees: ['the field cards'], group: 'content' },
	'events.read': { sees: ['your events'], group: 'team' },
	'events.manage': { sees: ['planning events'], group: 'schedule' },
	'events.all': { sees: ['every team’s events'], group: 'schedule' },
	'events.view.all': { sees: ['every team’s events'], group: 'schedule' },
	'chat.read': { sees: ['team chat'], group: 'team' },
	'chat.post': { sees: ['writing in team chat'], group: 'team' },
	'chat.react': { sees: ['reacting in team chat'], group: 'team' },
	'chat.rooms.manage': { sees: ['tidying chat rooms'], group: 'schedule' },
	'chat.moderate': { sees: ['hiding chat messages'], group: 'people' },
	'chat.oversee': { sees: ['reading every chat room'], group: 'people' },
	'chat.voice': { sees: ['voice calls in team chat'], group: 'team' },
	'chat.ai': { sees: ['AI helpers in team chat'], group: 'team' },
	'chat.ai.draft': { sees: ['AI drafts of guides and briefs'], group: 'content' },
	'social.read': { sees: ['the social desk'], group: 'team' },
	'social.manage': { sees: ['marking posts as posted'], group: 'content' },
	'reviews.read': { sees: ['videos in review'], group: 'team' },
	'reviews.approve': { sees: ['approving videos'], group: 'content' },
	'social.youth.make': { sees: ['the youth board'], group: 'team' },
	'social.youth.approve': { sees: ['approving youth posts'], group: 'content' },
	'social.youth.oversee': { sees: ['the youth OK-to-post list'], group: 'content' },
	'clips.approve': { sees: ['sermon clip approvals'], group: 'content' },
	'team.directory': { sees: ['the team directory'], group: 'team' },
	'profiles.moderate': { sees: ['hiding a profile picture'], group: 'people' },
	'notices.read': { sees: ['notifications'], group: 'team', quiet: true },
	'push.manage': { sees: ['the phone notification switch'], group: 'setup' },
	'meetings.edit': { sees: ['meetings and rehearsals'], group: 'schedule' },
	'firstSunday.edit': { sees: ['the First Sunday pack'], group: 'content' },
	'newcomers.manage': { sees: ['new people'], group: 'people' },
	'feedback.send': { sees: ['sending feedback'], group: 'team' },
	'feedback.triage': {
		sees: ['feedback from the team', "how quick the hub is on the team's devices"],
		group: 'insights'
	},
	'gear.read': { sees: ['the gear list'], group: 'team' },
	'faults.report': { sees: ['reporting a fault'], group: 'team' },
	'todos.read': { sees: ['the team to-do list'], group: 'team' },
	'news.read': { sees: ['team news'], group: 'team' },
	'insights.read': { sees: ['your own numbers'], group: 'team' },
	'todos.manage': { sees: ['handing out to-dos'], group: 'schedule' },
	'gear.manage': { sees: ['gear records'], group: 'setup' },
	'faults.manage': { sees: ['the fault list'], group: 'setup' },
	'panic.edit': { sees: ['the help cards'], group: 'setup' },
	'songs.manage': { sees: ['the song log'], group: 'schedule' },
	'licences.manage': { sees: ['the licence list'], group: 'setup' },
	'library.read': { sees: ['the document library'], group: 'academy' },
	'library.manage': { sees: ['library documents'], group: 'content' },
	'search.manage': { sees: ['search words'], group: 'insights' },
	'search.ai': { sees: ['the search AI switch'], group: 'setup' },
	'service.read': { sees: ['the service page'], group: 'team' },
	'live.follow': { sees: ['the live run'], group: 'team' },
	'live.call': { sees: ['calling the live run'], group: 'today' },
	'stage.send': { sees: ['the stage message box on the live screen'], group: 'today' },
	'booth.status': { sees: ['the booth lamps'], group: 'team' },
	'integrations.manage': { sees: ['the booth links'], group: 'setup' },
	'captions.run': { sees: ['live captions in the booth'], group: 'today' },
	'captions.switch': { sees: ['the live captions switch'], group: 'setup' },
	'captions.transcripts': { sees: ['kept caption transcripts'], group: 'today' },
	'minors.read': {
		sees: ['under-18 records'],
		group: 'people',
		private: true,
		cannot: ['under-18 records']
	},
	'guardians.manage': {
		sees: ['guardian links'],
		group: 'people',
		private: true,
		cannot: ['guardian links']
	},
	'minors.manage': {
		sees: ['under-18 records'],
		group: 'people',
		private: true,
		cannot: ['under-18 records']
	},
	'safeguarding.manage': {
		sees: ['safeguarding training dates'],
		group: 'people',
		private: true,
		cannot: ['safeguarding training dates']
	},
	'swaps.use': { sees: ['swaps'], group: 'team' },
	'swaps.approve': { sees: ['approving swaps'], group: 'schedule' },
	'rota.draft': { sees: ['suggestions for open jobs'], group: 'schedule' },
	'practice.play': { sees: ['the practice drills'], group: 'academy' },
	'thanks.receive': { sees: ['thanks sent to you'], group: 'team' },
	'thanks.give': { sees: ['sending thanks'], group: 'people' },
	'recap.own': { sees: ['your part of the recap'], group: 'team' },
	'recap.manage': { sees: ['the Sunday recap'], group: 'today' },
	'tours.use': { sees: ['tours and tips'], group: 'team', quiet: true },
	'tours.counts': { sees: ['tour counts'], group: 'insights' },
	'roles.manage': { sees: ['giving roles'], group: 'people' },
	'teams.lead': { sees: ['adding members to their own team'], group: 'people' },
	'teams.manage': { sees: ['adding and retiring teams'], group: 'people' }
};

export interface CapabilityExtra {
	/** Short phrases that finish "Sees: ...", in plain words. */
	/** Short phrases that finish "Sees: ...", in plain words. */
	sees: string[];
	group: CapabilityGroup;
	/**
	 * Contact details, away dates, under-18 records and the roster. When a role lacks a private
	 * capability, its `cannot` phrases go in the "Cannot see" list.
	 */
	private?: boolean;
	/** What a role without this capability cannot see (private capabilities only). */
	cannot?: string[];
	/** Plumbing that opens a door but is nothing to tell a person about: left out of "Sees". */
	quiet?: boolean;
}

export type CapabilityEntry = { area: CapabilityArea; words: string } & CapabilityExtra;

/** Original words and area per capability, with the Roles screen's group, sees phrases and private flag beside them. */
export const CAPABILITY_WORDS: Record<Capability, CapabilityEntry> = Object.fromEntries(
	CAPABILITY_NAMES.map((k) => [k, { ...BASE[k], ...EXTRA[k] }])
) as Record<Capability, CapabilityEntry>;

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

/** Roles that can be previewed: the roles an admin gives here, and the team roles. */
export type PreviewRole = AnyRole;

export interface RolePreview {
	sees: string[];
	cannot: string[];
}

const unique = (xs: string[]) => [...new Set(xs)];

/**
 * What a role sees (the words of every capability it has, except plumbing) and what it cannot
 * (the `cannot` phrases of every private capability it lacks).
 */
export function rolePreview(role: AnyRole): RolePreview {
	const names = Object.keys(CAPABILITIES) as Capability[];
	// Through `can`, so the `lead` and `leader` words in a row count (a coordinator leads AV).
	// A team lead is asked with their own team, so the rows that name "the team" (jobs.manage,
	// team.news) read for them as they do on the page.
	const TEAM_ASKED: Capability[] = ['jobs.manage', 'team.news'];
	const team = /^([a-z][a-z0-9-]*):lead$/.exec(role)?.[1];
	const has = (c: Capability) =>
		can([role], c) || (!!team && TEAM_ASKED.includes(c) && can([role], c, team));
	const sees = names.filter((c) => has(c) && !CAPABILITY_WORDS[c].quiet);
	const lacks = names.filter((c) => !has(c) && CAPABILITY_WORDS[c].private);
	return {
		sees: unique(sees.flatMap((c) => CAPABILITY_WORDS[c].sees)),
		cannot: unique(lacks.flatMap((c) => CAPABILITY_WORDS[c].cannot ?? CAPABILITY_WORDS[c].sees))
	};
}

/** The roles with a first sentence of help, in the order the Roles screen lists them. */
export const HELP_ROLES = [
	'editor',
	'viewer',
	'pastor',
	'av:member',
	'creative:member',
	'creative:lead',
	'youth:member',
	'youth:lead',
	'worship:member',
	'worship:lead'
] as const;
export type HelpRole = (typeof HELP_ROLES)[number];

/** One sentence per role: its main thing, in words that name only what its capabilities give. */
export const ROLE_HELP_FIRST: Record<HelpRole, string> = {
	editor: 'Writes and publishes guides, checklists and the public pages.',
	viewer: 'Reads this Sunday, the gaps, training, the report and the guides.',
	pastor: "Sees every team's leader pages and talks in team chat, but changes nothing else.",
	'av:member': 'Ticks the Sunday checklists, reads the gear list and follows the live run.',
	'creative:member': 'Plans and makes posts on the social desk and takes shoots.',
	'creative:lead': 'Leads Creative: marks posts as posted and posts shoots.',
	'youth:member': 'Adds ideas and makes posts on the youth board.',
	'youth:lead': 'Approves posts on the youth board and marks them posted.',
	'worship:member': 'Reads the worship documents and the Band and booth guides.',
	'worship:lead': 'Leads the worship team: posts worship news and writes the Band and booth guides.'
};

/**
 * Things a help sentence may name, and the capabilities that give them. A sentence that matches
 * a term needs the role to hold at least one of its capabilities (never name what is not given).
 */
export const HELP_TERMS: { key: string; test: RegExp; caps: Capability[] }[] = [
	{
		key: 'write guides',
		test: /\b(writes|edits)\b[^.]*\bguides\b/i,
		caps: ['guides.edit', 'worship.guides']
	},
	{ key: 'guides', test: /\bguides\b/i, caps: ['guides.read'] },
	{ key: 'checklists', test: /\bchecklists\b/i, caps: ['checklists.edit', 'checklists.use'] },
	{ key: 'public pages', test: /\bpublic pages\b/i, caps: ['pages.edit'] },
	{ key: 'this Sunday', test: /\bthis Sunday\b/i, caps: ['staff.overview'] },
	{ key: 'the report', test: /\bthe report\b/i, caps: ['report.read'] },
	{ key: 'gear', test: /\bgear list\b/i, caps: ['gear.read'] },
	{ key: 'live run', test: /\blive run\b/i, caps: ['live.follow'] },
	{ key: 'social desk', test: /\bsocial desk\b/i, caps: ['social.read'] },
	{ key: 'shoots', test: /\bshoots?\b/i, caps: ['shoots.read', 'shoots.manage'] },
	{
		key: 'posted',
		test: /\bmarks (them |posts )?(as )?posted\b/i,
		caps: ['social.manage', 'social.youth.approve']
	},
	{ key: 'youth board', test: /\byouth board\b/i, caps: ['social.youth.make'] },
	{ key: 'approves', test: /\bapproves\b/i, caps: ['social.youth.approve'] },
	{ key: 'worship documents', test: /\bworship documents\b/i, caps: ['worship.read'] },
	{ key: 'worship news', test: /\bworship news\b/i, caps: ['news.write'] },
	{ key: 'roster', test: /\broster\b/i, caps: ['rota.read'] },
	{ key: 'rota changes', test: /\b(changes|edits) the rota\b/i, caps: ['rota.edit'] },
	{ key: 'contact details', test: /\bcontact details\b/i, caps: ['rota.read', 'enquiries.read'] },
	{ key: 'leader pages', test: /\bleader pages\b/i, caps: ['rota.read'] }
];

/** The terms each help sentence must carry: the role's main thing. */
export const ROLE_MAIN: Record<HelpRole, string[]> = {
	editor: ['write guides', 'public pages'],
	viewer: ['this Sunday', 'the report'],
	pastor: ['leader pages'],
	'av:member': ['checklists', 'gear'],
	'creative:member': ['social desk'],
	'creative:lead': ['posted'],
	'youth:member': ['youth board'],
	'youth:lead': ['approves'],
	'worship:member': ['worship documents'],
	'worship:lead': ['worship news']
};
