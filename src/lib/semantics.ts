// The one map of what things look like at a glance (docs/DESIGN.md "Icons and semantics"):
// key to icon, hue and word. Components read it (ui/IconTile, Card `sem`, ListRow `sem`...)
// so a destination, a card type or a kind of row looks the same everywhere. A hue never
// carries meaning alone: the icon or tile always sits beside a word. Red and green are not
// decoration here: `ok` is only for a finished or confirmed state.
import { jobName, stemIcon } from '#lib/catalog.js';
import { serviceName } from './catalog.js';
import type { ExtraIcon } from './icon-paths.js';

export type BaseIcon =
	| 'home'
	| 'palette'
	| 'doc'
	| 'jobs'
	| 'route'
	| 'plus'
	| 'camera'
	| 'team'
	| 'clock'
	| 'slides'
	| 'mail'
	| 'heart'
	| 'mic'
	| 'music'
	| 'video'
	| 'live'
	| 'calendar'
	| 'list'
	| 'user'
	| 'check'
	| 'book'
	| 'chart'
	| 'external'
	| 'search'
	| 'edit'
	| 'info'
	| 'alert'
	| 'wrench'
	| 'inbox'
	| 'bell'
	| 'chat'
	| 'medal'
	| 'bolt'
	| 'layers'
	| 'arrow-right'
	| 'arrow-left'
	| 'close';
export type SemIcon = BaseIcon | ExtraIcon;

/** Hues, drawn from tokens by `[data-hue]` in app.css: seven accents, then the job colours
 *  (job things only), then the two state hues and plain grey. */
export const HUES = [
	'blue',
	'indigo',
	'purple',
	'pink',
	'orange',
	'cyan',
	'slate',
	'sound',
	'pp',
	'cam',
	'stream',
	'photo',
	'video',
	'ok',
	'warn',
	'neutral'
] as const;
export type Hue = (typeof HUES)[number];

export interface Semantic {
	icon: SemIcon;
	hue: Hue;
	label: string;
	/** A real no from a person (red ink): only `state-cant`. */
	bad?: boolean;
	/** Drawn as an outline, never a fill ("Not yet", "Off"). */
	outline?: boolean;
	/** Still waiting on an answer ("Not yet"): a firm dashed edge in the ink colour, so it reads
	 *  apart from a plain chip at phone width (flow audit 2026-12-11). Calm, never red. */
	waiting?: boolean;
}

const s = (
	icon: SemIcon,
	hue: Hue,
	label: string,
	look?: { bad?: boolean; outline?: boolean; waiting?: boolean }
): Semantic => ({ icon, hue, label, ...look });

export const SEMANTICS = {
	// Destinations
	'my-sundays': s('calendar', 'blue', 'Home'),
	'this-sunday': s('team', 'cyan', 'Services'),
	'for-you': s('inbox', 'pink', 'For you'),
	academy: s('book', 'purple', 'Academy'),
	paths: s('route', 'purple', 'Job paths'),
	courses: s('medal', 'purple', 'Courses'),
	guides: s('book', 'indigo', 'Guides'),
	/** Today's reading and prayer (public-domain texts, docs/CHAT-NEXT-PLAN.md section 6). */
	faith: s('book', 'indigo', 'Today’s reading'),
	/** The Academy Library (courses, guides, practice, Churchfront), not the documents. */
	'learn-library': s('book', 'purple', 'Library'),
	checklists: s('list', 'cyan', 'Checklists'),
	news: s('megaphone', 'orange', 'News'),
	chat: s('chat', 'indigo', 'Chat'),
	shoots: s('camera', 'photo', 'Shoots'),
	/** Sunday prep: the sermon series calendar, what we need for a Sunday, the announcement loop. */
	series: s('calendar', 'orange', 'Sermon series'),
	prep: s('list', 'orange', 'Sunday prep'),
	loop: s('slides', 'orange', 'Announcement loop'),
	brand: s('layers', 'purple', 'Brand kit'),
	/** The brand kit's sections: one icon each, so the tiles tell the sections apart. */
	'brand-logos': s('image', 'purple', 'Logos'),
	'brand-colours': s('palette', 'purple', 'Colours'),
	'brand-fonts': s('type', 'purple', 'Fonts'),
	'brand-templates': s('doc', 'purple', 'Templates'),
	'brand-examples': s('check', 'purple', 'Do and don’t'),
	'brand-voice': s('chat', 'purple', 'Voice'),
	galleries: s('camera', 'indigo', 'Galleries'),
	todos: s('list', 'slate', 'To-dos'),
	social: s('megaphone', 'pink', 'Social'),
	/** The social desk's views (ui/Tabs on the week board). */
	'social-formats': s('layers', 'pink', 'Formats'),
	'social-reviews': s('video', 'pink', 'Reviews'),
	'social-playbook': s('book', 'pink', 'Playbook'),
	'social-lookback': s('chart', 'pink', 'Look-back'),
	'social-youth': s('shield', 'indigo', 'Youth board'),
	details: s('user', 'indigo', 'My details'),
	settings: s('sliders', 'slate', 'Settings'),
	tools: s('sliders', 'slate', 'Tools and settings'),
	help: s('question', 'orange', "Something's wrong?"),
	today: s('sun', 'orange', 'Today'),
	schedule: s('calendar', 'blue', 'Schedule'),
	people: s('team', 'indigo', 'People'),
	training: s('route', 'purple', 'Training'),
	content: s('globe', 'cyan', 'Content'),
	insights: s('chart', 'pink', 'Insights'),
	setup: s('wrench', 'slate', 'Setup'),
	overview: s('home', 'blue', 'Overview'),
	order: s('list', 'purple', 'Order of service'),
	staff: s('home', 'blue', 'Church overview'),
	// Views of one thing (tabs)
	draft: s('note', 'slate', 'Draft rota'),
	'worship-docs': s('mic', 'purple', 'Worship documents'),
	'band-schedule': s('mic', 'purple', 'Band schedule'),
	roster: s('list', 'cyan', 'Roster'),
	enquiries: s('user-plus', 'pink', 'Enquiries'),
	roles: s('shield', 'slate', 'Roles'),
	'your-team': s('team', 'slate', 'Your team'),
	'all-content': s('list', 'cyan', 'All content'),
	'all-pages': s('list', 'slate', 'All leader pages'),
	'hub-settings': s('wrench', 'slate', 'Hub settings'),
	'job-wording': s('slides', 'cyan', 'Job wording'),
	pages: s('globe', 'cyan', 'Public pages'),
	media: s('image', 'orange', 'Pictures'),
	emails: s('mail', 'indigo', 'Email words'),
	report: s('chart', 'pink', 'Report'),
	recap: s('calendar', 'pink', 'Sunday recap'),
	health: s('heart', 'pink', 'Rota health'),
	'live-runs': s('history', 'pink', 'Live runs'),
	logs: s('history', 'slate', 'Logs'),
	switches: s('sliders', 'indigo', 'Switches'),
	// Pages the feature branches added (wave one)
	directory: s('user', 'indigo', 'People'),
	gear: s('layers', 'cyan', 'Gear'),
	// Gear's other three views (GearTabs): every tab wears an icon, or none does.
	'gear-map': s('route', 'cyan', 'Booth map'),
	'gear-cables': s('list', 'cyan', 'Cable schedule'),
	'gear-upkeep': s('wrench', 'cyan', 'Upkeep'),
	'gear-wishlist': s('heart', 'cyan', 'Wishlist'),
	progress: s('bolt', 'purple', 'Progress'),
	'new-people': s('user-plus', 'pink', 'New people'),
	'first-sunday': s('flag', 'orange', 'First Sunday'),
	feedback: s('mail', 'indigo', 'Feedback'),
	requests: s('mail', 'blue', 'Requests'),
	meetings: s('clock', 'blue', 'Meetings'),
	events: s('calendar', 'indigo', 'Events'),
	faults: s('alert', 'orange', 'Faults'),
	songs: s('note', 'purple', 'Song log'),
	licences: s('clock', 'slate', 'Licences'),
	'help-cards': s('question', 'orange', 'Help cards'),
	// The document library (docs/REFERENCE.md "Document library"): the section, then one per kind.
	library: s('note', 'indigo', 'Documents and manuals'),
	'lib-manual': s('book', 'indigo', 'Manual'),
	'lib-wiring': s('route', 'cyan', 'Wiring and diagrams'),
	'lib-procedure': s('list', 'blue', 'Procedure'),
	'lib-checklist': s('check', 'blue', 'Checklist original'),
	'lib-meeting': s('team', 'purple', 'Meeting notes and decisions'),
	'lib-photo': s('image', 'orange', 'Photo of equipment'),
	'lib-paperwork': s('inbox', 'slate', 'Vendor or install paperwork'),
	'lib-other': s('note', 'slate', 'Other'),
	'record-of-changes': s('history', 'slate', 'Record of changes'),
	// Cards and sections
	needs: s('bell', 'orange', 'Needs you'),
	systems: s('live', 'cyan', 'Systems'),
	cover: s('hand', 'orange', 'Cover and gaps'),
	confirm: s('user-check', 'blue', 'Who has confirmed'),
	'next-up': s('calendar', 'blue', 'Next up'),
	changes: s('history', 'slate', 'Recent changes'),
	coverage: s('chart', 'blue', 'Jobs filled'),
	'by-job': s('jobs', 'cyan', 'Coverage by job'),
	'training-by-job': s('route', 'purple', 'Training by job'),
	'sign-ins': s('key', 'indigo', 'Hub sign-ins'),
	'next-sundays': s('calendar', 'blue', 'Your next Sundays'),
	year: s('chart', 'pink', 'Your year'),
	path: s('route', 'purple', 'Your path'),
	'get-set-up': s('flag', 'orange', 'Get set up'),
	'this-phone': s('smartphone', 'blue', 'This phone'),
	'phone-push': s('smartphone', 'cyan', 'Notifications to phones'),
	reach: s('smartphone', 'pink', 'Reach'),
	'open-jobs': s('plus', 'cyan', 'Open jobs'),
	'try-new': s('plus', 'cyan', 'Try something new'),
	fixes: s('wrench', 'orange', "Something's wrong?"),
	'cover-asks': s('hand', 'orange', 'Can you cover?'),
	dates: s('calendar', 'cyan', 'Dates and calendar'),
	away: s('user-x', 'orange', "Sundays I'm away"),
	wishes: s('heart', 'pink', 'My wishes'),
	learning: s('book', 'purple', 'Learning'),
	practice: s('target', 'orange', 'Practice'),
	appearance: s('sliders', 'indigo', 'How the hub looks'),
	'menu-focus': s('layers', 'cyan', 'What the menu shows'),
	calendar: s('calendar', 'blue', 'Your calendar'),
	devices: s('key', 'slate', 'Signed in on'),
	'watch-player': s('video', 'pink', 'Watch page player'),
	'booth-checks': s('check', 'indigo', 'Checked at the booth'),
	notices: s('bell', 'cyan', 'Notifications'),
	tours: s('question', 'purple', 'Tours and tips'),
	services: s('clock', 'blue', 'Services'),
	'swap-date': s('sync', 'cyan', 'Next swap date'),
	coordinators: s('shield', 'indigo', 'Leaders'),
	specials: s('flag', 'orange', 'Special services'),
	places: s('pin', 'indigo', 'Places'),
	contact: s('phone', 'cyan', 'How to reach them'),
	'on-hub': s('key', 'slate', 'On the hub'),
	swaps: s('sync', 'orange', 'Swaps'),
	trend: s('chart', 'blue', 'Trend'),
	target: s('target', 'orange', 'Goal'),
	searches: s('search', 'slate', 'Searches'),
	'search-admin': s('search', 'slate', 'Search'),
	speed: s('gauge', 'slate', 'Speed'),
	helped: s('heart', 'pink', 'Did the guides help?'),
	// The search answer card (components/search/AnswerCard.svelte)
	answer: s('search', 'indigo', 'Answer'),
	'answer-yes': s('thumbs-up', 'indigo', 'Yes, it helped'),
	'answer-no': s('thumbs-down', 'slate', 'Not really'),
	'answer-tell': s('megaphone', 'indigo', 'Tell the leaders'),
	'answer-share': s('share-up', 'cyan', 'Send to a teammate'),
	'answer-saved': s('history', 'slate', 'Saved on this device'),
	'answer-follow': s('question', 'indigo', 'Ask a follow-up'),
	'answer-web': s('external', 'cyan', 'From the web'),
	'answer-general': s('info', 'slate', 'General knowledge'),
	'answer-next': s('search', 'indigo', 'People also ask'),
	'guide-gaps': s('book', 'indigo', 'Guide gaps'),
	// "Needs you" rows, by kind (admin-queue.ts QueueKey)
	'need-cant': s('user-x', 'orange', "Can't make it"),
	'need-offers': s('hand', 'cyan', 'Offers to cover'),
	'need-open': s('calendar', 'warn', 'Open jobs'),
	'need-inturn': s('clock', 'blue', 'Asking in turn'),
	'need-inturn-out': s('user-x', 'orange', 'Nobody left to ask'),
	'need-enquiries': s('user-plus', 'pink', 'New enquiries'),
	'need-signoffs': s('medal', 'purple', 'Sign-offs'),
	'need-sync': s('sync', 'warn', 'Rota'),
	'need-misses': s('search', 'slate', 'Searches'),
	'need-gaps': s('book', 'indigo', 'Guide gaps'),
	'need-guardian': s('shield', 'indigo', 'Guardian contact'),
	'need-chat': s('flag', 'orange', 'Reported message'),
	'need-ask': s('chat', 'indigo', 'Ask the leaders'),
	'need-away': s('calendar', 'slate', 'Away dates'),
	'need-back': s('user', 'cyan', 'Back after all'),
	'need-clips': s('video', 'pink', 'Sermon clips'),
	'need-events': s('calendar', 'indigo', 'Events'),
	'need-faults': s('alert', 'orange', 'Faults'),
	'need-feedback': s('mail', 'indigo', 'Feedback'),
	'need-flags': s('flag', 'orange', 'Flags'),
	'need-interests': s('hand', 'pink', 'Interested'),
	'need-licences': s('clock', 'slate', 'Licences'),
	'need-milestones': s('medal', 'purple', 'Milestones'),
	'need-order': s('list', 'purple', 'Order of worship'),
	'need-prep': s('slides', 'blue', 'Sunday prep'),
	'need-requests': s('mail', 'blue', 'Media requests'),
	'need-safeguarding': s('shield', 'indigo', 'Training dates'),
	'need-shoots': s('camera', 'photo', 'Shoots'),
	'need-swaps': s('sync', 'orange', 'Swaps'),
	'need-upkeep': s('wrench', 'cyan', 'Gear upkeep'),
	'need-youth': s('shield', 'indigo', 'Youth post'),
	'need-youth-ended': s('shield', 'slate', 'Youth list'),
	// The Worship workspace's Needs you (team-queue.ts worshipQueue): the band's own hue.
	'need-band': s('mic', 'purple', 'Band services'),
	'need-band-cant': s('user-x', 'orange', "Can't make it"),
	'need-band-offers': s('hand', 'cyan', 'Offers to play'),
	'need-band-swaps': s('sync', 'orange', 'Band swaps'),
	'need-band-signups': s('user-plus', 'pink', 'Band sign-ups'),
	// A run of service the AI fallback picked out of the planner's document (worship-ai.ts)
	'read-by-ai': s('alert', 'warn', 'Read by AI, check it'),
	// Under 18s: calm hues, never red
	'under-18': s('shield', 'indigo', 'Under 18'),
	supervision: s('team', 'orange', 'Check supervision'),
	consent: s('image', 'cyan', 'Photo consent'),
	'in-picture': s('team', 'indigo', 'Who is in it'),
	// For you items, by kind (server/for-you.ts ForYouKind)
	// Board stages (enquiries and training)
	// The social desk's post states (src/lib/social.ts STATES). Posted is the finished state.
	'social-idea': s('note', 'slate', 'Idea'),
	'social-making': s('edit', 'blue', 'Being made'),
	'social-ready': s('flag', 'orange', 'Ready to post'),
	'social-posted': s('check', 'ok', 'Posted'),
	// The youth account's calm words beside a card's state (never red)
	'youth-waiting': s('clock', 'blue', 'Waiting for a check'),
	'youth-change': s('edit', 'orange', 'Needs a change'),
	'youth-approved': s('check', 'ok', 'Approved'),
	'youth-down': s('archive', 'slate', 'Taken down'),
	'youth-worry': s('question', 'indigo', 'Something worrying?'),
	'stage-new': s('user-plus', 'pink', 'New'),
	'stage-contacted': s('phone', 'blue', 'Contacted'),
	'stage-tried': s('flag', 'orange', 'Tried a Sunday'),
	'stage-joined': s('user-check', 'ok', 'Joined'),
	'stage-closed': s('archive', 'neutral', 'Not going ahead'),
	'stage-not': s('plus', 'neutral', 'Not started'),
	'stage-learning': s('book', 'purple', 'Learning'),
	'stage-trained': s('medal', 'ok', 'Trained'),
	// Jobs: the stem is the job; its colour tokens and icon follow what a leader picked (catalog.ts)
	'job-sound': {
		...s('mic', 'sound', ''),
		get icon() {
			return (stemIcon('sound') ?? 'mic') as SemIcon;
		},
		get label() {
			return jobName('sound');
		}
	},
	'job-pp': {
		...s('slides', 'pp', ''),
		get icon() {
			return (stemIcon('pp') ?? 'slides') as SemIcon;
		},
		get label() {
			return jobName('pp');
		}
	},
	'job-cam': {
		...s('video', 'cam', ''),
		get icon() {
			return (stemIcon('cam') ?? 'video') as SemIcon;
		},
		get label() {
			return jobName('cam');
		}
	},
	'job-stream': {
		...s('live', 'stream', ''),
		get icon() {
			return (stemIcon('stream') ?? 'live') as SemIcon;
		},
		get label() {
			return jobName('stream');
		}
	},
	'job-photo': {
		...s('camera', 'photo', ''),
		get icon() {
			return (stemIcon('photo') ?? 'camera') as SemIcon;
		},
		get label() {
			return jobName('photo');
		}
	},
	'job-video': {
		...s('video', 'video', ''),
		get icon() {
			return (stemIcon('video') ?? 'video') as SemIcon;
		},
		get label() {
			return jobName('video');
		}
	},
	// Shot list tags (src/lib/shot-list.ts): Photo and Video wear their job keys; these two are
	// neutral, and the star is the must-have mark (always beside its words).
	'shot-both': s('layers', 'neutral', 'Both'),
	'shot-detail': s('search', 'neutral', 'Detail'),
	'shot-must': s('star', 'orange', 'Must have'),
	// Services, system lamps, states, headline numbers and actions
	'service-contemporary': {
		...s('mic', 'cyan', 'Contemporary'),
		get label() {
			return serviceName('Contemporary');
		}
	},
	'service-traditional': {
		...s('book', 'indigo', 'Traditional'),
		get label() {
			return serviceName('Traditional');
		}
	},
	'lamp-sync': s('sync', 'cyan', 'Rota'),
	'lamp-coverage': s('jobs', 'blue', 'Coverage'),
	'lamp-confirm': s('user-check', 'indigo', 'Confirmations'),
	// Booth lamps (#lib/booth.ts): the gear each job runs, so the job's hue and icon.
	booth: s('live', 'cyan', 'Is the booth ready?'),
	'booth-obs': s('live', 'stream', 'Stream'),
	'booth-pp': s('slides', 'pp', 'Slides'),
	'booth-desk': s('mic', 'sound', 'Sound desk'),
	'state-confirmed': s('check', 'ok', 'Confirmed'),
	'state-done': s('check', 'ok', 'Done'),
	'state-not-yet': s('circle-dashed', 'neutral', 'Not yet', { outline: true, waiting: true }),
	'state-waiting': s('circle-half', 'neutral', 'Waiting'),
	'state-needed': s('alert', 'warn', 'Needed'),
	'state-cant': s('user-x', 'neutral', "Can't make it", { bad: true }),
	'state-on': s('dot', 'ok', 'On'),
	'state-off': s('minus', 'neutral', 'Off', { outline: true }),
	'state-saved': s('check', 'ok', 'Saved'),
	'state-saving': s('sync', 'neutral', 'Saving'),
	'state-on-phone': s('smartphone', 'neutral', 'Saved on this phone'),
	'state-not-synced': s('sync', 'neutral', 'Not synced yet'),
	'state-next': s('arrow-right', 'blue', 'Next'),
	'state-started': s('clock', 'neutral', 'Started'),
	// Part way on a job (the Training tab's "Training"): the learning hue, never amber, since
	// learning is not a warning. The half circle is the shape "Learning" has always had.
	'state-learning': s('circle-half', 'purple', 'Learning'),
	'state-signed-off': s('user-check', 'ok', 'Signed off'),
	'state-being-checked': s('search', 'neutral', 'Being checked'),
	'state-live': s('live', 'ok', 'Live'),
	'state-draft': s('edit', 'neutral', 'Draft'),
	'state-built-in': s('doc', 'neutral', 'Built-in', { outline: true }),
	'state-scheduled': s('calendar', 'blue', 'Scheduled'),
	'state-unpublished': s('alert', 'warn', 'Changes not published'),
	'state-needs-details': s('info', 'neutral', 'Needs details'),
	// Worth a second look (a rota pick that is away, already on, over a limit or not trained).
	'state-check': s('info', 'neutral', 'To check'),
	'state-needs-release': s('note', 'neutral', 'Needs a release'),
	// Waiting on a person, not wrong (M23, 2026-12-03): neutral, never amber. Only a real risk
	// of losing work ("Unsaved changes", `docState`) or a gap on a Sunday is amber.
	'state-archived': s('archive', 'neutral', 'Archived', { outline: true }),
	'state-held': s('shield', 'warn', 'Held'),
	'state-release-on-file': s('check', 'ok', 'Release on file'),
	'state-on-rota': s('user-check', 'ok', 'On rota'),
	'state-off-rota': s('minus', 'neutral', 'Off rota', { outline: true }),
	'state-draft-to-check': s('edit', 'neutral', 'Draft to check'),
	'state-needs-day': s('calendar', 'neutral', 'Needs a day'),
	'state-needs-buddy': s('team', 'neutral', 'Needs a buddy'),
	'state-day-set': s('calendar', 'blue', 'Day set'),
	'state-been-along': s('check', 'ok', 'Been along'),
	'state-owner-only': s('shield', 'neutral', 'Only you can change this'),
	'kpi-open': s('calendar', 'warn', 'Open slots'),
	'kpi-people': s('team', 'indigo', 'People on the rota'),
	'kpi-signed-in': s('key', 'cyan', 'Signed in this month'),
	'kpi-trained': s('medal', 'purple', 'Trained on a job'),
	'act-add': s('plus', 'blue', 'Add'),
	'act-edit': s('edit', 'blue', 'Edit'),
	'act-report': s('alert', 'orange', 'Report a problem'),
	'act-guide': s('wrench', 'indigo', 'Guide'),
	// Search results, by kind (#lib/search/kinds.ts)
	'find-wrong': s('alert', 'orange', "Something's wrong?"),
	'find-help': s('question', 'orange', 'Help cards'),
	'find-fix': s('wrench', 'orange', 'Fix it now'),
	'find-sunday': s('calendar', 'blue', 'Sundays'),
	'find-action': s('bolt', 'blue', 'Do something'),
	'find-guide': s('book', 'indigo', 'Guides'),
	'find-lesson': s('medal', 'purple', 'Lessons'),
	'find-checklist': s('list', 'cyan', 'Checklists'),
	'find-document': s('image', 'indigo', 'Documents'),
	'find-gear': s('layers', 'cyan', 'Gear'),
	'find-fault': s('alert', 'orange', 'Faults'),
	'find-news': s('megaphone', 'orange', 'News'),
	'find-meeting': s('clock', 'blue', 'Meetings'),
	'find-shoot': s('camera', 'photo', 'Shoots'),
	// The parts of a field card (DESIGN.md "Field cards"); the card's own job colour is the hue.
	'card-setup': s('sliders', 'slate', 'Set it once'),
	'card-shot': s('camera', 'slate', 'Every shot'),
	'card-fix': s('wrench', 'slate', 'Fix it'),
	'card-shots': s('slides', 'slate', 'Shot list'),
	'card-habits': s('target', 'slate', 'Habits'),
	'card-rules': s('shield', 'slate', 'Room rules'),
	'card-before': s('list', 'slate', 'Before'),
	'card-after': s('check', 'slate', 'After'),
	'card-tricky': s('info', 'slate', 'Tricky bits'),
	'find-event': s('calendar', 'indigo', 'Events'),
	'find-course': s('medal', 'purple', 'Courses'),
	'find-path': s('route', 'purple', 'Job paths'),
	'find-person': s('user', 'indigo', 'People'),
	'find-video': s('video', 'slate', 'Videos to learn from'),
	'find-term': s('info', 'indigo', 'Glossary'),
	'find-page': s('globe', 'cyan', 'Public pages'),
	'find-screen': s('home', 'slate', 'Pages'),
	'find-chat': s('chat', 'indigo', 'Chat messages'),
	// Team chat step 4: reports and the leaders' oversight view. Attention words, never red.
	'chat-oversight': s('shield', 'indigo', 'Chat oversight'),
	'chat-report': s('flag', 'orange', 'Reported'),
	'chat-hidden': s('minus-circle', 'slate', 'Hidden by a leader'),
	'chat-down': s('close', 'slate', 'Taken down by the writer'),
	'chat-young': s('user', 'neutral', 'Under-18s may read', { outline: true }),
	// Chat rooms in the rail, the header and Jump to (2026-12-05 redesign): one tile per kind of
	// room, always beside the room's name. Team hues follow the team, never a state.
	// The workspace switcher (Sidebar, HubNav "Switch to"): one tile per workspace that says
	// what the team does, never the landing page's own tile (2026-12-09).
	'workspace-av': s('headphones', 'blue', 'AV Team'),
	'workspace-creative': s('camera', 'photo', 'Creative'),
	'workspace-worship': s('music', 'purple', 'Worship'),
	'chat-room-av': s('mic', 'cyan', 'AV room'),
	'chat-room-creative': s('camera', 'orange', 'Creative room'),
	'chat-room-worship': s('heart', 'purple', 'Worship room'),
	'chat-room-youth': s('team', 'pink', 'Youth room'),
	'chat-room-leaders': s('shield', 'indigo', 'Leaders room'),
	'chat-room-everyone': s('team', 'blue', 'Everyone room'),
	'chat-room-crew': s('calendar', 'slate', 'Crew room'),
	'chat-room-ask': s('shield', 'slate', 'Ask the leaders'),
	'chat-room-dm': s('chat', 'slate', 'Direct message'),
	// Build C: rooms that make themselves (DESIGN.md "Rooms that make themselves").
	'chat-room-info': s('megaphone', 'blue', 'Info room'),
	'chat-room-help': s('question', 'indigo', 'Help desk'),
	'chat-room-learn': s('book', 'indigo', 'Learning room'),
	'chat-room-kit': s('wrench', 'slate', 'Kit room'),
	'chat-room-faith': s('heart', 'purple', 'Faith room'),
	'chat-room-job': s('jobs', 'cyan', 'Job room'),
	'chat-room-first': s('hand', 'orange', 'First Sunday room'),
	'chat-room-event': s('calendar', 'blue', 'Event room'),
	'chat-mentions': s('bell', 'indigo', 'Mentions and replies'),
	// The empty palette: "Try asking" questions, and the "Speak a search" mic.
	'find-ask': s('question', 'indigo', 'Try asking'),
	'search-voice': s('mic', 'slate', 'Speak a search'),
	// The sound desk trainer's Try it cards: sound things take the Sound job hue.
	'desk-gain': s('mic', 'sound', 'Gain'),
	'desk-eq': s('sliders', 'sound', 'EQ'),
	'desk-fader': s('sliders', 'sound', 'Fader'),
	// The slides trainer's actions (docs/REFERENCE.md "Slides trainer"), in the ProPresenter job hue.
	'slides-next': s('arrow-right', 'pp', 'Next'),
	'slides-prev': s('arrow-left', 'pp', 'Previous'),
	'slides-clear': s('close', 'pp', 'Clear'),
	'slides-logo': s('image', 'pp', 'Logo'),
	'slides-live': s('live', 'pp', 'Live'),
	fallback: s('info', 'slate', 'Item')
} as const satisfies Record<string, Semantic>;

export type SemKey = keyof typeof SEMANTICS;

/** A content document's state (a checklist, meeting, news item...) to its `state-*` key, so
 *  every content table draws Live, Draft and Archived the same way (M24). */
export const CONTENT_STATE = {
	live: 'state-live',
	changes: 'state-unpublished',
	draft: 'state-draft',
	archived: 'state-archived'
} as const;

/** Look a key up. A key nobody has mapped yet gets the plain fallback. */
export function sem(key: string): Semantic {
	return (SEMANTICS as Record<string, Semantic>)[key] ?? SEMANTICS.fallback;
}

const PATHS: Record<string, SemKey> = {
	'/my': 'my-sundays',
	'/my/schedule/next': 'this-sunday',
	'/my/schedule': 'schedule',
	'/my/for-you': 'for-you',
	'/my/news': 'news',
	'/my/chat': 'chat',
	'/my/faith': 'faith',
	'/my/shoots': 'shoots',
	'/my/series': 'series',
	'/admin/prep': 'prep',
	'/admin/prep/series': 'series',
	'/admin/prep/loop': 'loop',
	'/my/brand': 'brand',
	'/my/galleries': 'galleries',
	'/my/shoots/spots': 'shoots',
	'/my/requests': 'requests',
	'/my/todos': 'todos',
	'/my/events': 'events',
	'/my/social': 'social',
	'/my/social/formats': 'social-formats',
	'/my/social/reviews': 'social-reviews',
	'/my/social/playbook': 'social-playbook',
	'/my/social/look-back': 'social-lookback',
	'/my/details': 'details',
	'/my/settings': 'settings',
	'/my/help': 'help',
	'/worship-team/help': 'help',
	'/my/tools': 'tools',
	'/my/team/people': 'directory',
	'/my/insights': 'insights',
	'/my/gear': 'gear',
	'/my/gear/map': 'gear-map',
	'/my/gear/upkeep': 'gear-upkeep',
	'/my/gear/wishlist': 'gear-wishlist',
	'/my/calendar': 'calendar',
	'/my/checklist': 'checklists',
	'/my/swap': 'swaps',
	'/my/availability': 'dates',
	'/my/learn/progress': 'progress',
	'/my/learn': 'academy',
	'/my/learn/library': 'learn-library',
	'/my/learn/courses': 'courses',
	'/my/learn/paths': 'paths',
	'/wiki': 'guides',
	'/wiki/library': 'library',
	'/wiki/library/record': 'record-of-changes',
	'/admin/wiki/library': 'library',
	'/worship-team': 'overview',
	'/worship-team/news': 'news',
	'/worship-team/band': 'band-schedule',
	'/admin': 'today',
	'/admin/creative': 'today',
	'/admin/creative/schedule': 'schedule',
	'/admin/creative/people': 'roster',
	'/admin/creative/health': 'health',
	'/admin/creative/emails': 'emails',
	'/admin/staff': 'staff',
	'/admin/schedule': 'schedule',
	'/admin/draft': 'draft',
	'/admin/worship': 'worship-docs',
	'/admin/worship/band': 'band-schedule',
	'/admin/worship/band/people': 'band-schedule',
	'/admin/worship/band/choir': 'band-schedule',
	'/admin/worship/band/enquiries': 'band-schedule',
	'/admin/shoots': 'shoots',
	'/admin/shoots/spots/new': 'shoots',
	'/admin/requests': 'requests',
	'/admin/events': 'events',
	'/admin/people': 'people',
	'/admin/enquiries': 'enquiries',
	'/admin/new-people': 'new-people',
	'/admin/first-sunday': 'first-sunday',
	'/admin/feedback': 'feedback',
	'/admin/meetings': 'meetings',
	'/admin/gear': 'gear',
	'/admin/gear/map': 'gear-map',
	'/admin/faults': 'faults',
	'/admin/songs': 'songs',
	'/admin/licences': 'licences',
	'/admin/panic': 'help-cards',
	'/admin/people/roles': 'roles',
	'/admin/people/safeguarding': 'under-18',
	'/admin/people/under-18': 'under-18',
	'/admin/people/children': 'people',
	'/admin/all': 'all-pages',
	'/admin/people/team': 'your-team',
	'/admin/training': 'training',
	'/admin/training/assigned': 'training',
	'/admin/paths': 'paths',
	'/admin/courses': 'courses',
	'/admin/courses/review': 'courses',
	'/admin/wiki': 'guides',
	'/admin/checklists': 'checklists',
	'/admin/content': 'all-content',
	'/admin/content/links': 'courses',
	'/admin/content/terms': 'courses',
	'/admin/content/verses': 'news',
	'/admin/content/field-cards': 'shoots',
	'/admin/content/shoot-templates': 'shoots',
	'/admin/content/shoot-reminders': 'shoots',
	'/admin/content/staff': 'directory',
	'/admin/content/brand': 'brand',
	'/admin/content/social': 'social',
	'/admin/clips': 'social',
	'/admin/content/settings': 'hub-settings',
	'/admin/content/teams': 'people',
	'/admin/content/order': 'order',
	'/admin/content/jobs': 'job-wording',
	'/admin/content/note': 'news',
	'/admin/content/minor-words': 'under-18',
	'/admin/content/invites': 'try-new',
	'/admin/pages': 'pages',
	'/admin/media': 'media',
	'/admin/news': 'news',
	'/admin/emails': 'emails',
	'/admin/report': 'report',
	'/admin/search': 'search-admin',
	'/admin/speed': 'speed',
	'/admin/health': 'health',
	'/admin/live': 'live-runs',
	'/admin/recap': 'recap',
	'/admin/stream': 'trend',
	'/admin/setup': 'setup',
	'/admin/setup/jobs': 'setup',
	'/admin/setup/places': 'setup',
	'/admin/setup/integrations': 'booth',
	'/admin/switches': 'switches',
	'/admin/logs': 'logs',
	'/admin/chat': 'chat-oversight'
};

/** The key for exactly this page (query, hash and a trailing slash ignored), else null. */
export function semKeyForPath(href: string): SemKey | null {
	const path = href.split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
	return PATHS[path] ?? null;
}

/**
 * The tile a page header wears: this page's own key, else the nearest page above it that has
 * one (a record page wears its list's tile, a sub-page its parent's), so no signed-in page
 * header is ever plain (docs/DESIGN.md "One header, one chip, one card header").
 */
export function semKeyNear(href: string): SemKey | null {
	let path = href.split(/[?#]/)[0].replace(/(.)\/+$/, '$1');
	while (path) {
		const key = PATHS[path];
		if (key) return key;
		path = path.slice(0, path.lastIndexOf('/'));
	}
	return null;
}

/** The coordinator area's destinations (admin-nav.ts group keys). */
export const GROUP_SEM = {
	today: 'today',
	schedule: 'schedule',
	band: 'band-schedule',
	order: 'worship-docs',
	people: 'people',
	academy: 'academy',
	booth: 'gear',
	content: 'content',
	insights: 'insights',
	setup: 'setup'
} as const satisfies Record<string, SemKey>;

/**
 * The tile for a headed card that did not name one: the first rule whose words appear in the
 * title, else the page's own entry, else the plain info tile. Every headed card in the signed-in
 * area carries an icon tile (docs/DESIGN.md "Card header"); name `sem` on the card to override.
 */
const TITLE_RULES: [RegExp, SemKey][] = [
	[/histor|version|recent|changes|revision/i, 'changes'],
	[/publish|preview|sees it|would see|as the team/i, 'pages'],
	[/progress|your level|unlocks|\bxp\b|milestone|rhythm/i, 'progress'],
	[/badge/i, 'progress'],
	[/course|lesson|quiz|churchfront|watch on|good places to start/i, 'courses'],
	[/learn|brush up|your learning|pick up where/i, 'learning'],
	[/fault|wrong|problem|if something|likely places/i, 'faults'],
	[/need something|help/i, 'help-cards'],
	[/first sunday|your day|the ropes|how was it|your first/i, 'first-sunday'],
	[/calendar|subscribe|reset the link|each app/i, 'calendar'],
	[/notification|news|announcement/i, 'news'],
	[/worship-team/i, 'worship-docs'],
	[/picture|photo|video|media|still shown|image/i, 'media'],
	[/open jobs|open roles|where to start/i, 'open-jobs'],
	[/trained|training|path|steps|academy/i, 'training'],
	[/who is|people|team|staff|new volunteers|coverage|stretched/i, 'people'],
	[/answers|feedback|helped|did this guide/i, 'feedback'],
	[/section|sharing|search/i, 'searches'],
	[/archive/i, 'stage-closed'],
	[/decision|target/i, 'target'],
	[
		/guide|about|what it is|good to know|on this page|this course|this guide|details|more to know|browse|why it|how to|what happens|what the|what teammates/i,
		'guides'
	],
	[/this sunday|schedule|next sunday|also this week|running order|blocking/i, 'this-sunday'],
	[/publish|basics|the card|the pack|title and/i, 'draft']
];

export function semForTitle(title: string, pathname: string): SemKey {
	for (const [re, key] of TITLE_RULES) if (re.test(title)) return key;
	return semKeyForPath(pathname) ?? 'fallback';
}
