// Page tours of the coordinator area: how a coordinator learns the admin side. Five to seven
// steps each, gated by the capability of the page. Several of these pages email people or
// write to the rota Sheet, so a step here only ever points and explains: never `advance`
// (registry.spec.ts holds that).
import type { Capability } from '#lib/capabilities.js';
import type { Place, Tour, TourStep } from '../types.js';

/** One step. No target: a card in the middle of the screen, for things that are not a spot. */
function at(target: string | null, title: string, body: string, place: Place = 'bottom'): TourStep {
	return target ? { target, title, body, place } : { title, body };
}

// Tours whose page changed in a way people should hear about (wave 2.6, 2026-12-03). A tour
// written as `{ ...tour(), version }` keeps its own number.
const VERSIONS: Record<string, number> = {
	'admin-schedule': 2,
	'admin-gear': 3,
	'admin-draft': 2,
	'admin-roster': 2,
	'admin-roles': 2,
	'admin-courses': 3,
	'course-editor': 2,
	'admin-guides': 3,
	'admin-pages': 2,
	'page-editor': 2,
	'admin-media': 3,
	'admin-emails': 2,
	'guide-editor': 3,
	'admin-events': 2,
	'admin-meetings': 2,
	'admin-switches': 3,
	'admin-songs': 2,
	'admin-licences': 2,
	'admin-logs': 2,
	'admin-recap': 2,
	'admin-health': 2
};

function tour(
	id: string,
	name: string,
	cap: Capability,
	routes: string[],
	steps: TourStep[]
): Tour {
	return { id, version: VERSIONS[id] ?? 1, kind: 'page', name, cap, routes, steps };
}

export const adminTours: Tour[] = [
	// Today. Version 2 (2026-12-03): Needs you is one row per piece of work, decided in a sheet.
	{
		...tour(
			'admin-today',
			'Today',
			'rota.read',
			['/admin'],
			[
				at(
					'needs-you',
					'Work the top row',
					'One row per thing waiting: tap one to decide it right there. On a phone, Catch up walks through them one at a time.'
				),
				at(
					'cover-gaps',
					'Later Sundays',
					'Open jobs further out: tap one to see who could cover. Put in goes straight into the rota Sheet.',
					'top'
				),
				at(
					'cover-gaps',
					'Asking someone',
					'Ask sends a question in the hub, with no email. Ask in turn, if shown, asks the list one at a time until Stop.',
					'top'
				),
				at(
					'who-confirmed',
					'Who has confirmed',
					'Who has said "I\'ll be there". "Not yet" is not a no.',
					'left'
				),
				at('systems', 'Is everything working?', 'Rota sync, coverage, confirmations and backup.'),
				at('admin-next-up', 'The next Sunday', 'Who is on and what is still open.', 'right'),
				at('team-numbers', 'How the team is doing', 'The headline numbers.', 'top')
			]
		),
		version: 2
	},

	// Schedule.
	tour(
		'admin-schedule',
		'Schedule',
		'rota.read',
		['/admin/schedule'],
		[
			at(
				'schedule-view',
				'Change the view',
				'All Sundays or just the ones with gaps, as a grid or a board.'
			),
			at('schedule-board', 'The Sundays', 'Every Sunday and who is on each job.', 'top'),
			at(
				'schedule-legend',
				'The legend',
				'"Confirmed" means they said they will be there. A name alone is not yet.'
			),
			at(
				'schedule-board',
				'Filling a job',
				'Open a Sunday and pick a name. Saving writes it into the rota Sheet.',
				'top'
			),
			at('fill-gap', 'Fill the next gap', 'Jumps to the first open job.'),
			at('page-tabs', 'The other views', 'Draft rota, worship documents, shoots and meetings.')
		]
	),
	tour(
		'admin-draft',
		'Draft rota helper',
		'rota.draft',
		['/admin/draft'],
		[
			at(
				'draft-helper',
				'Suggestions only',
				'This is a preview. Nothing changes until you accept a name.',
				'top'
			),
			at('chip-row', 'How far ahead', 'Pick how many weeks to look at.'),
			at(
				'draft-days',
				'Why that name',
				'Each suggestion says why: trained, not away, not used too often.',
				'top'
			),
			at(
				'draft-days',
				'One at a time',
				'Accepting puts that one job into the rota Sheet. Check it first.',
				'top'
			),
			at(
				null,
				'The Sheet keeps its own draft',
				'The Draft Rota tab is shown further down. The helper does not change it.'
			)
		]
	),
	tour(
		'admin-worship',
		'Worship documents',
		'staff.overview',
		['/admin/worship'],
		[
			at(
				'page-head',
				'From the planner',
				"The planner's Wednesday attachments arrive here by themselves."
			),
			at('list-tools', 'Which files', 'Switch between what is current and what was archived.'),
			at('data-table', 'One row per file', 'Each has its Sunday, service and kind.', 'top'),
			at(null, 'Filed wrong?', 'Move it to the right Sunday, or archive it. Nothing is deleted.'),
			at(null, 'Who sees them', "The team finds this week's files on This Sunday.")
		]
	),
	tour(
		'admin-shoots',
		'Shoots',
		'shoots.manage',
		['/admin/shoots'],
		[
			at('page-actions', 'Post a shoot', 'A day, a time, a place and how many people you need.'),
			at('list-tools', 'Find one', 'Switch between coming and past shoots.'),
			at(null, 'Who has a spot', 'Each shoot shows who claimed it, by first name to the team.'),
			at(null, 'Uploaded', 'People mark when their pictures are up.'),
			at(null, 'No emails', 'Posting or changing a shoot emails nobody and leaves the rota alone.')
		]
	),
	tour(
		'admin-events',
		'Events',
		'events.manage',
		['/admin/events'],
		[
			at('page-actions', 'Add an event', 'Any day and time, for one team, with the crew it needs.'),
			at(
				'data-table',
				'Everything off the grid',
				'Shoots and special services sit here too.',
				'top'
			),
			at(null, 'The crew', 'Crew shows each role and who is on it, with room to put someone in.'),
			at(null, 'Taking a place', 'The team can take an open place from their Events page.'),
			at(null, 'No emails', 'Nothing here emails anyone or writes to the rota Sheet.')
		]
	),
	tour(
		'admin-meetings',
		'Meetings',
		'meetings.edit',
		['/admin/meetings'],
		[
			at('page-actions', 'Post a meeting', 'Meetings and rehearsals start here.'),
			at('data-table', 'What is coming', 'Open one to change it.', 'top'),
			at(null, 'Where people see it', 'It shows in their "For you" list, and they answer there.'),
			at(null, 'Who is coming', 'The meeting shows who said yes, no or has not answered.'),
			at(null, 'Nothing is emailed', 'If it is urgent, tell people yourself as well.')
		]
	),

	// People.
	tour(
		'admin-people',
		'Everyone',
		'rota.read',
		['/admin/people'],
		[
			at('list-tools', 'Find someone', 'Search by name or filter by job.'),
			at(
				'data-table',
				'One line each',
				'Jobs and training at a glance. Open a name for their page.',
				'top'
			),
			at('chip-row', 'Under 18s', 'Their own list. Only leaders can see it.'),
			at('page-actions', 'Invite someone', 'The join link lets a newcomer ask to try a Sunday.'),
			at('page-tabs', 'The other views', 'New people, the Roster, enquiries and roles.')
		]
	),
	// The record page (2026-12-01, UI pass 4): steps point only at what the first tab shows.
	{
		...tour(
			'person',
			'A person page',
			'rota.read',
			['/admin/people/[name]'],
			[
				at('person-contact', 'How to reach them', 'Email and phone, for leaders only.', 'right'),
				at('person-wishes', 'What they would like', 'How often, and what suits them.', 'right'),
				at(
					'person-tabs',
					'The rest of the record',
					'Learning, Sundays and Care (first Sunday and under 18) each have a tab.',
					'bottom'
				),
				at(
					'person-signoff',
					'Sign-offs',
					'Sign off a Sunday step only when it happened. It moves their training up.',
					'bottom'
				),
				at('person-thanks', 'Thanks', 'Say thank you. Only they and leaders see it.', 'left')
			]
		),
		version: 3
	},
	tour(
		'new-people',
		'New people',
		'newcomers.manage',
		['/admin/new-people'],
		[
			at(null, 'The first eight weeks', 'Everyone who is new, and what would help each one next.'),
			at(
				'new-people-list',
				'One card each',
				'Their first day, buddy and what is left to do.',
				'top'
			),
			at(null, 'A buddy helps', 'Plan a first Sunday from their person page.'),
			at(null, 'How was it?', 'Their answer shows here. Only leaders read it.'),
			at('page-tabs', 'Related views', 'Enquiries and the Roster are next door.')
		]
	),
	tour(
		'admin-roster',
		'Roster',
		'rota.read',
		['/admin/roster'],
		[
			at('list-tools', 'Find people', 'Filter by who is on the rota, or search a name.'),
			at(
				'data-table',
				'From the Sheet',
				'This is the Roster tab, with how each person likes to be reached.',
				'top'
			),
			at(null, 'Change it in the Sheet', 'The hub reads the Roster and never writes to it.'),
			at(null, 'Who can sign in', 'Someone needs to be "On rota" with an email address.'),
			at(null, 'Phone numbers', 'They stay in the Sheet.')
		]
	),
	tour(
		'enquiries',
		'Enquiries board',
		'enquiries.read',
		['/admin/enquiries'],
		[
			at(
				'enquiry-board',
				'From hello to joined',
				'People who asked to try a Sunday. Each column is a stage.',
				'top'
			),
			at('enquiry-card', 'A card', 'Open it for what they wrote and how to reach them.', 'right'),
			at(
				null,
				'The ticks on a card',
				'What is left by hand: on the Roster, a first day set, a buddy picked.'
			),
			at(
				'enquiry-card',
				'Moving a card',
				'Drag it or use its menu. Moving a card emails nobody.',
				'right'
			),
			at(null, 'Not going ahead', 'Park it there. Nothing is ever deleted.'),
			at('join-link', 'Invite someone', 'Copy this link so people can ask to try a Sunday.')
		]
	),
	tour(
		'admin-roles',
		'Roles',
		'roles.manage',
		['/admin/people/roles'],
		[
			at(
				'data-table',
				'Who has a role',
				'Extra access on top of what the rota Sheet gives.',
				'top'
			),
			at(
				'role-form',
				'Giving a role',
				'Pick a person and a role. Read the line under it first.',
				'top'
			),
			at(
				null,
				'What each can see',
				'Editors write guides and pages. Church staff read the report, never contacts.'
			),
			at(
				null,
				'Worship roles',
				'The band sees first names. Their leader also writes worship news.'
			),
			at(null, 'Taking one back', '"Take away" removes that extra access. The rota stays as it is.')
		]
	),

	// Academy.
	tour(
		'training',
		'Training board',
		'rota.read',
		['/admin/training'],
		[
			at(
				'training-view',
				'Table or board',
				'Two ways to look at who can do what. Courses are on their own tab.'
			),
			at('training-main', 'Who can do what', 'This is the Training tab of the rota Sheet.', 'top'),
			at(
				null,
				'The board only goes up',
				'Moving someone up signs off their step. Moving down is not allowed here.'
			),
			at('sign-off', 'Sign off a Sunday', 'Use it once someone has really done the step.'),
			at('page-tabs', 'The rest of learning', 'Job paths, courses, guides and checklists.')
		]
	),
	tour(
		'admin-paths',
		'Job paths',
		'training.edit',
		['/admin/paths'],
		[
			at(
				'page-head',
				'One path per job',
				'A path is the steps from a first video to running the job alone.'
			),
			at('data-table', 'The jobs', 'Open one to change its steps.', 'top'),
			at(null, 'Who sees them', 'Volunteers follow them in the Academy.'),
			at(
				null,
				'Sign-off steps',
				'Sunday steps are signed off by a leader, on the person page or the board.'
			),
			at('page-tabs', 'Next door', 'Courses, guides and checklists.')
		]
	),
	tour(
		'path-editor',
		'Editing a job path',
		'training.edit',
		['/admin/paths/[job]'],
		[
			at('path-intro', 'The introduction', 'A few lines on what the job is.', 'right'),
			at('path-edit-steps', 'The steps', 'Videos, guides, courses and Sundays, in order.', 'top'),
			at(null, 'Sign-off steps', 'Mark a step for sign-off when a leader should see it happen.'),
			at(null, 'Ticks are kept', 'Changing words keeps what people have already ticked.'),
			at(null, 'Publishing', 'Volunteers see nothing new until you publish.')
		]
	),
	tour(
		'admin-courses',
		'Courses',
		'training.edit',
		['/admin/courses'],
		[
			at('page-actions', 'New course', 'Start one from here.'),
			at('page-head', 'Courses and exams', 'Short lessons with a few questions at the end.'),
			at(
				'list-tools',
				'Find a course',
				'Views for what is not published yet, being checked or archived, and a search. A row opens its editor.'
			),
			at(null, 'Drafts are private', 'Volunteers see only what you publish.'),
			at('page-tabs', 'Next door', 'Job paths, guides and checklists.')
		]
	),
	tour(
		'course-editor',
		'Editing a course',
		'training.edit',
		['/admin/courses/[slug]'],
		[
			at('course-basics', 'The basics', 'Name, team and a short description.', 'right'),
			at(
				'course-lessons',
				'Lessons',
				'Each lesson is a row. Open one to pick its guide, add links or a check; the arrows change the order.',
				'top'
			),
			at(
				'course-quiz',
				'The final exam',
				'Each question is a row that opens. A miss is never shown in red, and people can try again.',
				'top'
			),
			at(null, 'Save as you go', 'Save keeps your draft. Nobody sees it yet.'),
			at(null, 'Publish', 'Publishing puts your version in the Academy.')
		]
	),
	tour(
		'admin-guides',
		'Guides',
		'worship.guides',
		['/admin/wiki'],
		[
			at('page-actions', 'New guide', 'Start one from here.'),
			at(
				'list-tools',
				'Find a guide',
				'Search, or show only drafts, changes waiting or the archive.'
			),
			at(
				'data-table',
				'Open to edit',
				'Each row says if the team can read it yet. The dots move or archive a guide.',
				'top'
			),
			at(
				null,
				'Archive, never delete',
				'An archived guide is hidden from the team and can come back.'
			),
			at(null, 'Links keep working', 'Renaming or moving a guide does not break links to it.')
		]
	),
	tour(
		'guide-editor',
		'Guide editor',
		'worship.guides',
		['/admin/wiki/[id]'],
		[
			at(
				'editor-toolbar',
				'Format as you type',
				'Headings, lists, pictures and tables. No codes to learn.'
			),
			at('editor-body', 'Write here', 'What you see is close to what the team reads.', 'top'),
			at(
				'guide-state',
				'Saved or not',
				'The chip beside it says what the team can read. This tells you if your changes are safe yet.'
			),
			at('guide-preview', 'Preview', 'See the page as it will look.'),
			at('guide-save', 'Save draft', 'Keeps your changes without showing them to the team yet.'),
			at('guide-publish', 'Publish', 'Puts your changes live. Older versions are kept too.'),
			at(
				'guide-more',
				'History and archive',
				'Go back to an old version, move the guide or archive it.'
			)
		]
	),
	tour(
		'admin-checklists',
		'Checklists',
		'checklists.edit',
		['/admin/checklists'],
		[
			at('page-head', 'One per job and service', 'The steps people tick on a Sunday.'),
			at('data-table', 'The lists', 'Open one to change its steps.', 'top'),
			at(
				null,
				'The Sheet is a copy',
				'Once published here, the hub list wins over the Checklists tab.'
			),
			at(null, 'Who sees them', 'Whoever is on that job, in "My checklist".'),
			at('page-tabs', 'Next door', 'Job paths, courses and guides.')
		]
	),
	tour(
		'checklist-editor',
		'Editing a checklist',
		'checklists.edit',
		['/admin/checklists/[slug]'],
		[
			at(
				'editor-body',
				'Edit in place',
				"Change a step's words where it is, so ticks people made still count.",
				'top'
			),
			at('editor-toolbar', 'Formatting', 'Notes can go inside a step.'),
			at(null, 'Replacing a step', 'Deleting a step and typing a new one starts its ticks again.'),
			at('page-actions', 'Publish', 'The team sees your version once you publish it.'),
			at('history', 'History', 'Every change is kept and can be brought back.', 'top')
		]
	),
	tour(
		'admin-library',
		'Document library',
		'library.manage',
		['/admin/wiki/library', '/admin/wiki/library/add'],
		[
			at('page-actions', 'Add a document', 'It works from a phone too: add a link or a file.'),
			at('library-views', 'Which documents', 'All, needs typing, leaders only or archived.'),
			at(
				null,
				'Current or Superseded',
				'Mark the old one Superseded so nobody follows it by mistake.'
			),
			at(null, 'Leaders only', 'Choose it for anything volunteers should not see.'),
			at(
				'library-docs',
				'Change or archive',
				'Open a document to edit it. Archive, never delete.',
				'top'
			),
			at(
				'library-flags',
				'Flagged as out of date',
				'When a volunteer flags a document it lands here. Say it is still right, or fix it.',
				'top'
			)
		]
	),

	// Content.
	tour(
		'admin-pages',
		'Public pages',
		'pages.edit',
		['/admin/pages'],
		[
			at('data-table', 'What everyone sees', 'The public pages, from Home to Try a Sunday.', 'top'),
			at(null, 'Open to edit', 'Your changes are a working copy until published.'),
			at(null, 'Preview first', 'The preview shows the working copy to editors only.'),
			at(null, 'The home page', 'Only an admin can publish Home.'),
			at('page-tabs', 'Also here', 'All content, pictures, team news and email words.')
		]
	),
	tour(
		'page-editor',
		'Page editor',
		'pages.edit',
		['/admin/pages/[slug]'],
		[
			at(
				'page-sections',
				'Sections',
				'A page is a stack of sections. Press one to edit it; drag, or use the arrows, to move it.',
				'right'
			),
			at('page-add', 'Add a section', 'Pick one by its picture, then fill in its words.'),
			at(
				'page-preview',
				'Preview',
				'The saved copy, as a visitor would see it. It jumps to the section you are editing.',
				'left'
			),
			at(
				'editor-actions',
				'Save and publish',
				'Save keeps your draft. Publish puts it live for everyone.'
			),
			at(
				'page-later',
				'Publish later',
				'Choose a time and the hub publishes the saved copy then.',
				'top'
			),
			at(null, 'Who can publish Home', 'Only an admin can publish the home page.'),
			at('history', 'History', 'Every saved version is kept and can be brought back.', 'top')
		]
	),
	tour(
		'admin-media',
		'Pictures',
		'media.upload',
		['/admin/media'],
		[
			at(
				'page-actions',
				'Add pictures or videos',
				'Drop in one or many. Everything the public pages show starts here.'
			),
			at(
				'list-tools',
				'Find one',
				'Each group shows how many it holds. Search answers as you type.'
			),
			at(
				'picture-grid',
				'What each one needs',
				'Release on file, needs details, needs a release, or held.',
				'top'
			),
			at(
				null,
				'The release tick',
				'A public page can show it only with a release ticked and who approved it.'
			),
			at(null, 'Children', 'Never caption a child by name. Hold a picture if unsure.')
		]
	),
	tour(
		'admin-news',
		'Team news',
		'news.write',
		['/admin/news'],
		[
			at('page-actions', 'Write news', 'A short update beats a long email chain.'),
			at('data-table', 'What is out', 'Open one to change or archive it.', 'top'),
			at(null, 'Who it is for', 'Pick the audience. Others never see it.'),
			at(null, 'Where it shows', 'On My Sundays and in "For you".'),
			at(null, 'Nothing is emailed', 'Publishing sends no email or push.')
		]
	),
	tour(
		'news-editor',
		'Editing a news item',
		'news.write',
		['/admin/news/[slug]'],
		[
			at('page-head', 'One item', 'Title, audience and the words.'),
			at('editor-body', 'The words', 'Keep it short. Say what to do and by when.', 'top'),
			at(null, 'Pin it', 'Pinned news stays at the top until the date you pick.'),
			at('page-actions', 'Publish', 'It shows to that audience as soon as you publish.'),
			at(null, 'Archive, never delete', 'Old news can be put away and brought back.')
		]
	),
	tour(
		'admin-emails',
		'Email words',
		'emails.edit',
		['/admin/emails'],
		[
			at(
				'page-head',
				'The short emails',
				'The words for the new emails. Nothing is sent from here.'
			),
			at('list-tools', 'Preview as someone', 'Pick a person to see what they would get.'),
			at('page-actions', 'Edit the words', 'Only the subject, opening and closing can change.'),
			at(null, 'The live parts', 'Dates, jobs and buttons are filled in for each person.'),
			at(null, 'Off for now', 'These emails stay off until they are switched on.')
		]
	),
	tour(
		'email-editor',
		'Editing an email',
		'emails.edit',
		['/admin/emails/[kind]'],
		[
			at('page-head', 'One email', 'Its subject, opening and closing.'),
			at(null, 'The fixed part', 'The middle is filled in for each person and cannot be edited.'),
			at(null, 'Preview', 'Check it as a real person before publishing.'),
			at('page-actions', 'Publish', 'The next email built uses your words.'),
			at('history', 'History', 'Older wording can be brought back.', 'top')
		]
	),
	tour(
		'admin-linked-children',
		'Linked children',
		'guardians.manage',
		['/admin/people/children'],
		[
			at(
				null,
				'A guardian asked',
				'They want their child on the rota. The child has no email of their own.'
			),
			at(
				null,
				'Pick the Roster row',
				'Or add the child to the Roster with no email. Nobody is emailed.'
			),
			at(
				null,
				'The Guardian column',
				"Your OK writes the Roster's Guardian column, so the parent signs in for the child."
			),
			at(
				null,
				'Mark them under 18',
				'On the Under 18s page, with their consent, if that is not done yet.'
			),
			at(null, 'Ending a link', 'Close a link whenever it is no longer right. The history stays.')
		]
	),
	tour(
		'admin-first-sunday',
		'First Sunday pack',
		'firstSunday.edit',
		['/admin/first-sunday'],
		[
			at(null, 'What a newcomer reads', 'Parking, the door, when to arrive and what happens.'),
			at('page-actions', 'Which team', 'The media team and the creative team have their own.'),
			at('editor-body', 'Make it real', 'Type true directions here, in plain words.', 'top'),
			at(null, 'Save, then publish', 'Newcomers see only what is published.'),
			at(null, 'Never blank', 'Parts you leave alone show the starting words.')
		]
	),

	// Insights.
	tour(
		'admin-report',
		'Report',
		'report.read',
		['/admin/report'],
		[
			at('report-period', 'Pick the period', 'The numbers change to match.'),
			at('team-report', 'Headline numbers', 'Counts only. No names anywhere in this report.'),
			at(
				'report-view',
				'Four views',
				'Trends, cover and enquiries, the numbers table, and how the team uses the hub.'
			),
			at('report-trends', 'Trends', 'How things move over time.', 'top'),
			at(
				'page-actions',
				'Print or download',
				'Take it to the church leadership as a page or a spreadsheet.'
			),
			at(null, 'It builds up daily', 'Charts fill in as days pass. Early on they look thin.')
		]
	),
	tour(
		'admin-recap',
		'Sunday recap',
		'recap.manage',
		['/admin/recap'],
		[
			at(
				'page-head',
				'After a Sunday',
				'A short look back: who served, checklists, faults and thanks.'
			),
			at('recap-served', 'Who served', 'Taken from the rota.', 'right'),
			at('recap-words', 'Your words', 'Add or change the note before sharing.', 'top'),
			at(
				'recap-share',
				'Share or keep',
				'Publish it as team news, or keep it private. Nothing is emailed.',
				'top'
			),
			at(null, 'Their own part', 'A volunteer sees only their own part of a recap.')
		]
	),
	// The leaders' index (2026-12-05): a way to browse every page behind the seven destinations.
	tour(
		'admin-all',
		'All leader pages',
		'admin.enter',
		['/admin/all'],
		[
			at(
				'all-find',
				'Find a page',
				'Type a name or what it does. The list narrows as you type, and nothing opens until you pick one.'
			),
			at(
				'all-groups',
				'The seven destinations',
				'Every page you can open sits under the destination that holds it, with a line on what it is for.',
				'top'
			),
			at(
				null,
				'Only what you can open',
				'A page your role cannot open is never listed, so nothing here leads to a dead end.'
			),
			at(
				null,
				'Tabs and sub-pages',
				'Opening a page lights its tab in its destination. A sub-page has a back link instead of a tab.'
			),
			at(
				'nav-admin-all',
				'Always one click away',
				'This link sits at the foot of the sidebar, and under More on a phone.',
				'right'
			)
		]
	),
	tour(
		'admin-health',
		'Rota health',
		'health.read',
		['/admin/health'],
		[
			at('health-kpis', 'The headlines', 'How much the team carries this year.'),
			at(
				'health-view',
				'Load or planning',
				'Load is who carries what. Planning is the goal and your decisions.'
			),
			at('health-load', 'Sundays each', 'Who serves most. Aim to spread it out.', 'top'),
			at(null, 'Longest runs', 'Weeks in a row without a break. Long runs wear people out.'),
			at(
				'health-bench',
				'Bench by job',
				'Trained people compared with how many a job needs.',
				'top'
			),
			at(null, 'Names stay here', 'Church staff see team numbers only, never names.'),
			at(
				null,
				'Goals and decisions',
				'Open Planning to write down what you will try, and check back.'
			)
		]
	),
	// Chat oversight (team chat step 4): read only, so no step invites a press on a write.
	tour(
		'admin-chat',
		'Chat oversight',
		'chat.oversee',
		['/admin/chat'],
		[
			at('chat-kpis', 'The headlines', 'Rooms, messages, open reports and what came down.'),
			at(
				'chat-rooms',
				'Every room',
				'Counts only, never who wrote what. Rooms with a report come first.',
				'top'
			),
			at(null, 'Reports', 'Each open report waits on Today, where you decide it.'),
			at(
				'chat-record',
				'What came down',
				'Taken down by the writer or hidden by a leader. The words stay here for leaders.',
				'top'
			),
			at(null, 'Under-18s', '"May read" marks a room a young person could read. Never who.')
		]
	),
	// Chat for leaders (team chat step 5): asks, pictures and the live sheet. Pointing only.
	tour(
		'chat-leaders',
		'Chat for leaders',
		'chat.moderate',
		['/my/chat', '/my/chat/r/[room]'],
		[
			at(
				'chat-rail',
				'Every room you lead',
				'Team rooms, Leaders, crews and threads, newest first.',
				'right'
			),
			at(
				'chat-asks',
				'Asks to the leaders',
				'Private questions from the team. Every leader reads them, never one alone.',
				'right'
			),
			at(null, 'Waiting for a reply', "An ask whose last word is the asker's also shows on Today."),
			at(
				'chat-composer',
				'Answer in the room',
				'Your reply goes to the asker and the other leaders. Nobody else can read it.',
				'top'
			),
			at(
				null,
				'Pictures',
				'Open one for the viewer. A shown picture can go to the media library as a draft.'
			),
			at(
				null,
				'During a live run',
				'The crew room opens in a sheet over the cues. A quiet count, no sound.'
			)
		]
	),
	tour(
		'admin-feedback',
		'Feedback',
		'feedback.triage',
		['/admin/feedback'],
		[
			at('feedback-views', 'Sort it', 'New, noted, done and archived.'),
			at(null, 'From the team', 'Anyone signed in can send it from their menu.'),
			at(null, 'Noted or done', 'Mark each one so others know it was seen.'),
			at(null, 'Archive, never delete', 'Old ones stay findable.'),
			at(null, 'Tour numbers', 'Below, how many people finished or skipped each tour. Never who.')
		]
	),
	tour(
		'admin-rota-check',
		'Schedule check',
		'rota.read',
		['/admin/rota-check'],
		[
			at(
				null,
				'Sheet and hub',
				"Every place the rota Sheet and the hub's copy of the AV rota disagree."
			),
			at(
				null,
				'Clean since',
				'The date they last started agreeing everywhere. It is the go signal.'
			),
			at(
				null,
				'Read just now',
				'The list below reads the Sheet afresh, so it can take a few seconds.'
			),
			at(
				null,
				'Slot by slot',
				'Sundays by date and job, then the Roster, Training, Setup and specials.'
			),
			at(null, 'Read only', 'Nothing here changes the Sheet or the hub.')
		]
	),
	tour(
		'admin-away',
		'Away check',
		'rota.read',
		['/admin/away'],
		[
			at(null, 'Hub and Sheet', 'Where the hub and the rota Sheet disagree about who is away.'),
			at(null, 'Nothing moves alone', 'Each button settles one row. Nothing is changed for you.'),
			at(null, 'Only in the hub', 'Send it to the Sheet again, or end a single day in the hub.'),
			at(null, 'Only in the Sheet', 'Copy it into the hub. The first time, copy them all at once.'),
			at(null, 'Checked nightly', 'Needs you shows how many differ, from the last nightly check.')
		]
	),
	tour(
		'admin-search',
		'Search misses',
		'search.manage',
		['/admin/search'],
		[
			at(
				'search-misses',
				'Looked for, not found',
				'Words people searched that gave nothing. Never who searched.',
				'right'
			),
			at(null, 'Add a word', 'Teach search that two words mean the same thing.'),
			at(null, 'Link a guide', 'Point the words at a guide that already answers them.'),
			at(null, 'Start a guide', 'No answer yet? Begin one with those words.'),
			at(null, 'Ignore it', 'Not worth fixing? Ignore takes it off the list.')
		]
	),

	// Setup. Version 2 (2026-12-02): the switches moved to their own tab, Logs to Insights.
	// Version 3 (2026-12-05): the page is settings rows that say what the Sheet holds.
	{
		...tour(
			'admin-setup',
			'Rota setup',
			'rota.read',
			['/admin/setup'],
			[
				at(
					'setup-services',
					'Service times',
					'The names and times every Sunday uses, as the Sheet holds them now.',
					'right'
				),
				at('setup-swap', 'Swap date', 'The Sunday the two services trade times.', 'right'),
				at(
					'setup-coordinators',
					'Leaders',
					'Only these people can change the Schedule from the hub. Changed in the Sheet.',
					'left'
				),
				at(
					'setup-specials',
					'Special services',
					'Christmas Eve, Easter and the like, from the same tab.',
					'left'
				),
				at('page-tabs', 'Also in Setup', 'Switches, gear, faults and help cards.')
			]
		),
		version: 3
	},
	tour(
		'admin-switches',
		'Switches',
		'search.manage',
		['/admin/switches'],
		[
			at(
				'switches-summary',
				'Phone notices',
				'Choose who gets a buzz on their phone: nobody, only you, or everyone.',
				'right'
			),
			at(
				'switches-groups',
				'One section each',
				'Each row says what a switch does and how it stands. A warm mark means it reaches people or an outside service.',
				'left'
			),
			at(
				null,
				'Off until switched on',
				'The new emails, phone notifications and AI search all start off.'
			),
			at(null, 'Only admins switch', 'Leaders see where things stand and can reindex.'),
			at('page-tabs', 'Also in Setup', 'Rota setup, gear, faults and help cards.')
		]
	),
	tour(
		'admin-gear',
		'Gear',
		'gear.manage',
		['/admin/gear'],
		[
			at('page-actions', 'Add gear', 'Booth maps is beside it. Stickers and plans are under More.'),
			at(
				'gear-admin-list',
				'The list',
				'Pick a row to edit it. Its state and open faults sit beside it.',
				'top'
			),
			at(null, 'Never on a card', 'No serial numbers, passwords, network details or prices.'),
			at(null, 'Stickers last', "A sticker's address never changes, so print once."),
			at(null, 'Archive, never delete', 'Old gear is put away, not erased.')
		]
	),
	tour(
		'admin-songs',
		'Song log',
		'songs.manage',
		['/admin/songs'],
		[
			at('page-actions', 'Log or download', 'Log a song, or download the file for CCLI reporting.'),
			at(
				null,
				'From the orders of worship',
				'Songs the planner named wait for you to add them. Nothing is added by itself.'
			),
			at(null, 'Streamed or recorded', 'Say how each song was shared. The report counts both.'),
			at(null, 'Never the words', 'Titles and numbers only. No lyrics are kept.'),
			at(null, 'The CCLI file', 'Pick the dates, then download one row a song.')
		]
	),
	tour(
		'admin-licences',
		'Licences',
		'licences.manage',
		['/admin/licences'],
		[
			at('page-actions', 'Add a licence', 'What the team relies on, and when it renews.'),
			at(null, 'A role, not a person', 'Say who looks after each one by role.'),
			at(null, 'Needs you', 'A row shows on Today 30 days before a renewal.'),
			at(null, 'Never on a card', 'No prices, account numbers, logins or keys.'),
			at(null, 'Archive, never delete', 'An old licence is put away, not erased.')
		]
	),
	tour(
		'admin-gear-plans',
		'Plans',
		'gear.manage',
		['/admin/gear/plans'],
		[
			at(
				'page-actions',
				'A change, on paper first',
				'Try an addition or a retirement on the map without touching today.'
			),
			at(
				null,
				'Planned and Retiring',
				'The map draws these with a word and a pattern until you mark the plan installed.'
			),
			at(null, 'To check first', 'A short list of things to settle before anything is ordered.'),
			at(
				null,
				'Mark installed',
				'One press turns the plan into the real map and adds gear for new boxes.'
			),
			at(null, 'No prices', 'Link the shopping sheet instead: the hub keeps no costs.')
		]
	),
	tour(
		'admin-faults',
		'Faults',
		'faults.manage',
		['/admin/faults'],
		[
			at('fault-views', 'Which faults', 'Open ones first.'),
			at(null, 'What people reported', 'Each says the item, what happened and how bad it is.'),
			at(null, 'Move it on', 'Change its state as you look into it, or archive it.'),
			at('fault-by-item', 'By item', 'Gear that keeps breaking stands out here.', 'left'),
			at(null, 'No emails', 'A fault emails nobody and leaves the rota alone.')
		]
	),
	tour(
		'admin-panic',
		'Help cards',
		'panic.edit',
		['/admin/panic'],
		[
			at('page-actions', 'New or view', 'Add a card, or see them as operators do.'),
			at('panic-list', 'The cards', 'Each is one thing that goes wrong.', 'top'),
			at(
				null,
				'Check the drafts',
				'The starting cards are drafts. Read each and fix what is wrong.'
			),
			at(null, 'Who opens them', 'Someone in the booth, mid-service, on a phone.'),
			at(null, 'Never include', 'No passwords, network details or names.')
		]
	),
	tour(
		'panic-editor',
		'Editing a help card',
		'panic.edit',
		['/admin/panic/[slug]'],
		[
			at('page-head', 'One card', 'What is wrong, then what to try.'),
			at('panic-card', 'Keep it short', 'One short line a step.', 'right'),
			at(null, 'Who to grab', 'Name a role, not a person.'),
			at(null, 'Never include', 'No passwords, network details or names.'),
			at(null, 'Save it', 'Saving marks the card as checked by you.')
		]
	),
	// Version 2 (2026-12-02): Logs moved from Setup to Insights.
	{
		...tour(
			'admin-logs',
			'Logs',
			'rota.read',
			['/admin/logs'],
			[
				at(
					null,
					'What has happened',
					'Problem reports, join requests, swaps and Schedule changes.'
				),
				at('list-tools', 'Pick a log', 'Switch between them here.'),
				at('data-table', 'Newest first', 'The latest entries, to check what changed.', 'top'),
				at(null, 'Read only', 'Nothing here changes the rota.'),
				at('page-tabs', 'Also in Insights', 'Report, rota health, feedback and search.')
			]
		),
		version: 2
	},
	tour(
		'admin-live',
		'Live runs',
		'live.call',
		['/admin/live'],
		[
			at(null, 'Every called service', 'The planned order against the real times.'),
			at(
				'live-runs',
				'One row a run',
				'Open one for its figures, timeline, faults and show report.',
				'top'
			),
			at(null, 'How to call one', 'On the day, open This Sunday and press "Call the service".'),
			at(null, 'The show report', 'A few optional boxes after End, while it is fresh.'),
			at(null, 'No names shared', 'The summary others see carries no names.')
		]
	),
	tour(
		'admin-shot-spots',
		'Drawing a spot map',
		'shoots.manage',
		['/admin/shoots/spots/[id]'],
		[
			at(
				null,
				'Where to stand',
				'Pin the good places to shoot from in one room, and the places to keep clear.'
			),
			at(
				'spots-editor',
				'Add and drag',
				'Add a spot, drag it into place or move it with the arrow keys.'
			),
			at(null, 'Sample pictures', 'Only pictures cleared for showing can be picked.'),
			at(null, 'Keep clear', 'Mark aisles, the font and anywhere a camera would block someone.'),
			at(null, 'One Save', 'Nothing changes for the team until you press Save.')
		]
	)
];
