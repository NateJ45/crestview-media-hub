// Page tours of the team area and the Academy. Five to seven steps at most; a step whose
// target is not on screen is left out, so empty states and capabilities look after themselves.
import type { Tour } from '../types.js';

export const teamTours: Tour[] = [
	{
		id: 'my-sundays',
		// 2: lighter My Sundays (ACADEMY-PLAN phase 5): dates and the calendar are in My details.
		// 3: the home base (TEAMS-PLAN step 4a): "What is new" and "Your team this week" cards, shown
		// only while the hub setting teamFocus is on (a step whose target is absent is left out).
		// 4: phone-first pass (UI unity wave 2.1): away dates are one tap away under "Your next
		// Sundays" ("Away on a Sunday?"), so the last step is about the calendar only.
		version: 4,
		kind: 'page',
		name: 'My Sundays',
		cap: 'team.enter',
		routes: ['/my'],
		steps: [
			{
				target: 'ticket-when',
				title: 'Your next Sunday',
				body: 'When to arrive and your job. The date is just above.',
				place: 'bottom'
			},
			{
				target: 'answer',
				title: 'Can you make it?',
				body: 'Tap "I\'ll be there" so the team knows. If you can\'t, say so early.',
				place: 'bottom'
			},
			{
				target: 'next-sundays',
				title: 'What comes after',
				body: 'Your later Sundays. You can offer a swap from here too.',
				place: 'top'
			},
			{
				target: 'home-new-since',
				title: 'What is new',
				body: 'Anything added since you last looked: news, guides, courses and new faces. It says so when you are all caught up.',
				place: 'top'
			},
			{
				target: 'home-team-week',
				title: 'Your team this week',
				body: 'What your team has done and what is coming up. These cards follow the teams you are on.',
				place: 'top'
			},
			{
				target: 'first-run',
				title: 'Get set up',
				body: 'A few quick things to do once. It goes away when you are done.',
				place: 'top'
			},
			{
				target: 'my-more',
				title: 'Your calendar',
				body: 'Your calendar is in My details.',
				place: 'top'
			}
		]
	},
	{
		id: 'this-sunday',
		version: 2,
		kind: 'page',
		name: 'This Sunday',
		cap: 'team.enter',
		routes: ['/my/this-sunday'],
		steps: [
			{
				target: 'station-board',
				title: 'One board per service',
				body: 'Each tile is a station in the booth: sound, slides, cameras and stream.',
				place: 'bottom'
			},
			{
				target: 'station-tile',
				title: 'A station',
				body: 'The colour and icon say which job. The name says who has it.',
				place: 'right'
			},
			{
				target: 'station-lamp',
				title: 'The lamp',
				body: 'A word next to the light says where that station is. "Not yet" is fine.',
				place: 'top'
			},
			{
				target: 'your-tile',
				title: 'This one is you',
				body: 'Your tile is marked so you can find it fast.',
				place: 'right'
			},
			{
				target: 'sunday-inspector',
				title: 'Your part',
				body: 'Your job, who is beside you and your checklist.',
				place: 'left'
			}
		]
	},
	{
		id: 'order',
		version: 2,
		kind: 'page',
		name: 'Order of service',
		cap: 'worship.read',
		routes: ['/my/this-sunday/order', '/worship/order'],
		steps: [
			{
				target: 'cue-grid',
				title: 'The service as tiles',
				body: 'Read left to right, top to bottom. Each tile is one item.',
				place: 'top'
			},
			{
				target: 'cue-tile',
				title: 'Tap a tile',
				body: 'The bar names the kind of item. Tap the tile to see more.',
				place: 'right',
				advance: 'click',
				narrow: { place: 'bottom' }
			},
			{
				target: 'order-inspector',
				title: 'The details',
				body: 'What happens on this item and what your job does.',
				place: 'left'
			},
			{
				target: 'order-view',
				title: 'Grid or list',
				body: 'Switch to List if you would rather read it top to bottom.',
				place: 'bottom'
			},
			{
				target: 'live-now',
				title: 'Now',
				body: 'While the service is called, this shows what is on and what is next.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'live-call',
		version: 1,
		kind: 'page',
		name: 'Calling a service',
		cap: 'live.call',
		routes: ['/my/this-sunday', '/my/this-sunday/order'],
		needs: 'call-start',
		steps: [
			{
				target: 'call-start',
				title: 'Call the service',
				body: "Press this when you are ready. Everyone's screens will follow you.",
				place: 'bottom'
			},
			{
				target: 'station-board',
				title: 'Pre-flight',
				body: 'Stations tap their tile as they get ready. It is a reminder and never blocks you.',
				place: 'bottom'
			},
			{
				title: 'Standby, then Go',
				body: 'Standby warns the team about the next item. Go moves everyone on to it.'
			},
			{
				title: 'Back',
				body: 'Pressed Go too soon? Back takes everyone to the item before.'
			},
			{
				title: 'Take over',
				body: 'If the caller has to step away, another leader can take over.'
			},
			{
				title: 'End',
				body: 'End service sits up with the options, away from Go. It asks first, and you can take it back for two minutes.'
			},
			{
				title: 'The show report',
				body: 'Afterwards, jot down what went well. It is kept under Live runs.'
			}
		]
	},
	{
		id: 'academy',
		// 2: the "Sound desk" card (2026-11-30). 3: one step for all three practice screens.
		// 4: the job-first home (ACADEMY-PLAN phase 2): next step, your jobs, the library.
		version: 5,
		kind: 'page',
		name: 'Academy home',
		cap: 'team.enter',
		routes: ['/my/learn'],
		steps: [
			{
				target: 'next-up',
				title: 'Your next step',
				body: 'One good thing to do now. Start here if you are not sure.',
				place: 'bottom'
			},
			{
				target: 'job-progress',
				title: 'Your jobs',
				body: 'Each job has its path, a practice screen to try things on, and its guides.',
				place: 'top'
			},
			{
				target: 'academy-library',
				title: 'The library',
				body: 'Courses, guides, practice drills and Churchfront videos, whenever you want more.',
				place: 'left'
			},
			{
				target: 'academy-tabs',
				title: 'Your progress',
				body: 'Your level, badges and milestones live under Progress. Only you see them.',
				place: 'bottom'
			},
			{
				target: 'academy-help',
				title: "Something's wrong?",
				body: 'One place for help when gear misbehaves: quick cards, the guides and the problem form.',
				place: 'top'
			}
		]
	},
	{
		id: 'job-path',
		// 2: job pages (ACADEMY-PLAN phase 4): path, practise, guides, if something goes wrong.
		version: 3,
		kind: 'page',
		name: 'My jobs',
		cap: 'team.enter',
		routes: ['/my/learn/paths'],
		steps: [
			{
				target: 'path-jobs',
				title: 'Pick a job',
				body: 'Each job has its own page: its path, practice, guides and what to do when something goes wrong.',
				place: 'bottom'
			},
			{
				target: 'path-track',
				title: 'The path',
				body: 'Steps from the first video to running it alone.',
				place: 'bottom'
			},
			{
				target: 'path-steps',
				title: 'Tick as you go',
				body: 'Do a step, then tick it. Some Sunday steps are signed off by a leader.',
				place: 'top'
			},
			{
				target: 'path-about',
				title: 'At a glance',
				body: 'Where you are on this job, and what to do next.',
				place: 'left'
			}
		]
	},
	{
		id: 'progress',
		version: 3,
		kind: 'page',
		name: 'Progress',
		cap: 'team.enter',
		routes: ['/my/learn/progress'],
		steps: [
			{
				target: 'level-card',
				title: 'Your level',
				body: 'XP adds up from courses, paths and practice. Nothing is ever taken away.',
				place: 'right'
			},
			{
				target: 'next-quests',
				title: 'Next up',
				body: 'Easy ways to earn some more.',
				place: 'left'
			},
			{
				target: 'badges',
				title: 'Badges',
				body: 'The badges you have earned. See all to find out how to get the rest.',
				place: 'top'
			},
			{
				target: 'rewards',
				title: 'What you unlock',
				body: 'Higher levels give you new rings and colours.',
				place: 'top'
			}
		]
	},
	{
		id: 'practice',
		version: 2,
		kind: 'page',
		name: 'Practice',
		cap: 'practice.play',
		routes: ['/my/learn/practice'],
		steps: [
			{
				target: 'drills',
				title: 'Short drills',
				body: 'Quick games that practise real booth skills. Play only if you want to.',
				place: 'top'
			},
			{
				target: 'drill',
				title: 'One drill',
				body: 'Your best score is shown here. Only you see it.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'academy-library',
		version: 2,
		kind: 'page',
		name: 'Library',
		cap: 'guides.read',
		routes: ['/my/learn/library'],
		steps: [
			{
				target: 'library-filters',
				title: 'Everything in one list',
				body: 'Courses, guides, practice and Churchfront. Pick a kind or a job, or type what you need.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'guides',
		version: 1,
		kind: 'page',
		name: 'Guides',
		cap: 'guides.read',
		routes: ['/wiki'],
		steps: [
			{
				target: 'guides-search',
				title: 'Search the guides',
				body: 'The quickest way to an answer.',
				place: 'bottom'
			},
			{
				target: 'library-switch',
				title: 'Guides and documents',
				body: 'Manuals and files are here, under Documents.',
				place: 'bottom'
			},
			{
				target: 'guide-sections',
				title: 'Browse by section',
				body: 'Everything, grouped by topic.',
				place: 'top'
			},
			{
				target: 'guides-recent',
				title: 'Recently updated',
				body: 'What has changed lately.',
				place: 'top'
			}
		]
	},
	{
		id: 'library',
		version: 1,
		kind: 'page',
		name: 'Document library',
		cap: 'library.read',
		routes: ['/wiki/library'],
		steps: [
			{
				target: 'library-switch',
				title: 'Guides and documents',
				body: 'You are in Documents. The guides are right beside it.',
				place: 'bottom'
			},
			{
				target: 'library-tools',
				title: 'Find a document',
				body: 'Search, or filter by kind.',
				place: 'bottom'
			},
			{
				target: 'library-list',
				title: 'Open one',
				body: 'Manuals and handouts open from here.',
				place: 'top'
			}
		]
	},
	{
		// Faith across the hub: Prayer is in the Team menu now, and the Daily Office switch turns on
		// Pray now on home. Offered only, like every page tour; it never starts by itself.
		id: 'prayer',
		version: 1,
		kind: 'page',
		name: 'Prayer',
		cap: 'team.enter',
		routes: ['/my/faith'],
		steps: [
			{
				target: 'faith-band',
				title: 'Today’s reading',
				body: 'The same reading for everyone, picked by the date, in the colour of the time of day.',
				place: 'bottom'
			},
			{
				target: 'faith-choices',
				title: 'Your choices',
				body: 'Turn on the Daily Office and home shows Pray now: the prayer for this time of day, one tap away.',
				place: 'top'
			}
		]
	},
	{
		id: 'for-you',
		version: 2,
		kind: 'page',
		name: 'For you',
		cap: 'notices.read',
		routes: ['/my/for-you'],
		steps: [
			{
				target: 'notice-filters',
				title: 'Filter the list',
				body: 'Show just what needs an answer, or just schedule changes.',
				place: 'bottom'
			},
			{
				target: 'notice-list',
				title: 'New and waiting',
				body: 'Anything waiting on you is at the top. "More" on a new line marks it read.',
				place: 'top'
			},
			{
				target: 'notice-actions',
				title: 'Answer right here',
				body: 'One tap replies. No need to open anything else.',
				place: 'top'
			},
			{
				target: 'coming-up',
				title: 'Coming up',
				body: 'Meetings and dates ahead of you.',
				place: 'left'
			}
		]
	},
	{
		id: 'directory',
		version: 3,
		kind: 'page',
		name: 'Team directory',
		cap: 'team.directory',
		routes: ['/my/team'],
		steps: [
			{
				target: 'directory-filters',
				title: 'Filter by team or job',
				body: 'See who is on which team, and who does what.',
				place: 'bottom'
			},
			{
				target: 'directory-find',
				title: 'Find someone',
				body: 'Type a name to jump to them.',
				place: 'bottom'
			},
			{
				target: 'person-card',
				title: 'Say hello',
				body: 'Open a row to see more. People choose what they share.',
				place: 'top'
			},
			{
				target: 'my-profile-prompt',
				title: 'Your turn',
				body: 'Add a picture and a line about you.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'my-details',
		version: 1,
		kind: 'page',
		name: 'Your profile',
		cap: 'team.enter',
		routes: ['/my/details'],
		steps: [
			{
				target: 'profile-cards',
				title: 'Your profile',
				body: 'What the team sees about you. Contact details are only shared if you switch them on.',
				place: 'right',
				narrow: { place: 'bottom' }
			},
			{
				target: 'away-dates',
				title: 'Days away',
				body: 'Sundays you have said you cannot serve.',
				place: 'left'
			},
			{
				target: 'my-wishes',
				title: 'Your wishes',
				body: 'How often you would like to serve, and what suits you.',
				place: 'left'
			}
		]
	},
	{
		// Version 2 (2026-12-05): one inventory table with Needs attention and Due soon.
		id: 'gear',
		version: 2,
		kind: 'page',
		name: 'Gear',
		cap: 'gear.read',
		routes: ['/my/gear'],
		steps: [
			{
				target: 'gear-wrong',
				title: "Something's wrong",
				body: 'Gear playing up? The one help page: quick cards, the guides and the problem form.',
				place: 'bottom'
			},
			{
				target: 'gear-filters',
				title: 'Narrow the list',
				body: 'Needs attention, Due soon, or by name, job and room.',
				place: 'bottom'
			},
			{
				target: 'gear-item',
				title: 'One item',
				body: 'Its state, its next upkeep and any open fault. Open it to report one.',
				place: 'right'
			}
		]
	},
	{
		// Version 2 (2026-12-05): a pick opens beside the picture; cables can be picked too.
		id: 'gear-map',
		version: 2,
		kind: 'page',
		name: 'Booth map',
		cap: 'gear.read',
		routes: ['/my/gear/map/[id]'],
		steps: [
			{
				target: 'map-picture',
				title: 'The booth, drawn',
				body: 'Each box is a thing in the room and each line is a cable. Tap either to see what it joins.',
				place: 'bottom'
			},
			{
				target: 'map-text',
				title: 'Prefer words?',
				body: 'The text version lists every box with what goes in and what comes out.',
				place: 'top'
			}
		]
	},
	{
		id: 'kit-out',
		version: 1,
		kind: 'page',
		name: 'Kit out',
		cap: 'shoots.read',
		routes: ['/my/gear'],
		steps: [
			{
				target: 'kit-out',
				title: 'Who has the camera?',
				body: 'The photo and video kit that is out, and the day it is due back.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'kit-item',
		version: 1,
		kind: 'page',
		name: 'Taking kit',
		cap: 'shoots.read',
		routes: ['/my/gear/[id]'],
		steps: [
			{
				target: 'kit-panel',
				title: 'Take it, bring it back',
				body: 'Pick a day it is due back and tap once. Tap again when it is home.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'kit-have',
		version: 1,
		kind: 'page',
		name: 'What I have',
		cap: 'shoots.read',
		routes: ['/my/shoots'],
		steps: [
			{
				target: 'kit-have',
				title: 'Your kit',
				body: 'What you have out, with a Bring back button. Take kit picks several things for a shoot.',
				place: 'bottom'
			}
		]
	},
	{
		id: 'help-cards',
		version: 2,
		kind: 'page',
		name: 'Help cards',
		cap: 'gear.read',
		routes: ['/my/help'],
		steps: [
			{
				target: 'help-cards',
				title: 'What is happening?',
				body: 'Tap the one that matches. Try it now if you like.',
				place: 'right',
				advance: 'click'
			},
			{
				target: 'help-open',
				title: 'The card',
				body: 'Short steps to try. It also says who to grab.',
				place: 'left'
			}
		]
	},
	{
		id: 'availability',
		version: 2,
		kind: 'page',
		name: 'Days you are away',
		cap: 'team.enter',
		routes: ['/my/availability'],
		steps: [
			{
				target: 'away-tiles',
				title: 'Tap the Sundays',
				body: 'Mark the ones you cannot do.',
				place: 'bottom'
			},
			{
				target: 'how-often',
				title: 'How often',
				body: 'Tell us how much you would like to serve.',
				place: 'top'
			},
			{
				target: 'never-weeks',
				title: 'Never these weeks',
				body: 'For regular clashes, like every first Sunday.',
				place: 'top'
			},
			{
				target: 'away-send',
				title: 'Send it',
				body: 'Nothing changes until you press send.',
				place: 'top'
			}
		]
	},
	{
		id: 'swap',
		version: 2,
		kind: 'page',
		name: 'Offering a swap',
		cap: 'swaps.use',
		routes: ['/my/swap'],
		steps: [
			{
				target: 'swap-sundays',
				title: 'Which Sunday?',
				body: 'Pick the one you want to swap.',
				place: 'bottom'
			},
			{
				target: 'swap-people',
				title: 'Who could take it',
				body: 'Pick one of their Sundays, then send the ask. Or offer it to everyone trained.',
				place: 'top'
			},
			{
				target: 'swap-mine',
				title: 'Your swaps',
				body: 'Nothing changes on the rota until a leader says yes.',
				place: 'left'
			}
		]
	},
	{
		id: 'social',
		version: 2,
		kind: 'page',
		name: 'The social desk',
		cap: 'social.read',
		routes: ['/my/social'],
		steps: [
			{
				target: 'social-glance',
				title: 'This week at a glance',
				body: 'Whether anything has gone out yet, and the mix of posts a full week usually has.',
				place: 'bottom'
			},
			{
				target: 'social-board',
				title: 'The week board',
				body: 'Ideas, posts being made, posts ready to go and posts that went out. Use a card\x27s Move menu to move it on.',
				place: 'top'
			},
			{
				target: 'social-card',
				title: 'A post card',
				body: 'Open it to write the caption, add pictures and tick its checklist. A post is ready only once its pictures are cleared.',
				place: 'top'
			}
		]
	},
	{
		id: 'field-card',
		version: 1,
		kind: 'page',
		name: 'Field card',
		cap: 'shoots.read',
		routes: ['/my/shoots/card/[job]'],
		steps: [
			{
				target: 'fieldcard-lead',
				title: 'Your recipe card',
				body: 'Everything you need with the camera in your hand. It works with no signal once you have opened it.',
				place: 'bottom'
			},
			{
				target: 'fieldcard-setup',
				title: 'Set it once',
				body: 'Copy these onto the camera before the service. The words match the buttons on the church camera.',
				place: 'bottom'
			},
			{
				target: 'fieldcard-fix',
				title: 'Fix it',
				body: 'If a picture looks wrong, find what you see on the left and do what it says on the right.',
				place: 'left'
			}
		]
	},
	{
		// The shoot board's Pipeline view (docs/CREATIVE-TOOLS-PLAN.md part 2). Steps on any other
		// view have no target there, so they are left out.
		id: 'shoot-pipeline',
		version: 1,
		kind: 'page',
		name: 'The shoot pipeline',
		cap: 'shoots.read',
		routes: ['/my/shoots'],
		steps: [
			{
				target: 'shoot-pipeline',
				title: 'Where a shoot has got to',
				body: 'One row for each recent shoot. The word on the right says what it is waiting on, if anything.',
				place: 'bottom'
			},
			{
				target: 'shoot-pipeline-steps',
				title: 'Six steps',
				body: 'From shot to posted, each with a count. A tick is done, a half circle part way, an empty circle not yet.',
				place: 'top'
			}
		]
	},
	{
		// Shot spots (docs/CREATIVE-TOOLS-PLAN.md parts 2 and 3, docs/REFERENCE.md 'Shot spots').
		id: 'shot-spots',
		version: 1,
		kind: 'page',
		name: 'Shot spots',
		cap: 'shoots.read',
		routes: ['/my/shoots/spots/[id]'],
		steps: [
			{
				target: 'spots-map',
				title: 'Where to stand',
				body: 'Each card is a good place to shoot from. Tap one for a sample picture, the lens and the light.',
				place: 'bottom'
			},
			{
				target: 'spots-for',
				title: 'Spots for the day',
				body: 'Pick what is on, a baptism or a concert, and the spots that suit it stay bright.',
				place: 'bottom'
			},
			{
				target: 'spots-list',
				title: 'The same, as a list',
				body: 'Every spot by name, for when the map is hard to read on a small screen.',
				place: 'left'
			}
		]
	},
	{
		// Team chat (docs/CHAT-PLAN.md, docs/REFERENCE.md 'Team chat'). Pointing only: no step asks for a
		// press, since sending and asking both write. 3: the + holds files, polls and events (build A2).
		// 4: the Hub's room links, rules and slash commands (build C; skipped while off), in place of
		// the picker step (seven at most).
		id: 'chat',
		version: 4,
		kind: 'page',
		name: 'Team chat',
		cap: 'chat.read',
		routes: ['/my/chat/r/[room]'],
		steps: [
			{
				target: 'chat-rail',
				title: 'Your rooms',
				body: 'Your teams, the crew for this Sunday and the threads you can read. A number means new messages.',
				place: 'right'
			},
			{
				target: 'chat-bell',
				title: 'What reaches you',
				body: 'Choose All, Highlights, Mentions and replies or Nothing for this room, or mute it for a while.',
				place: 'bottom'
			},
			{
				target: 'chat-ask',
				title: 'Ask the leaders',
				body: 'A private room for you and the leaders only. Use it for anything you would rather not say in a room.',
				place: 'right'
			},
			{
				target: 'chat-hub-tools',
				title: 'Room links and tools',
				body: 'Links and rules for this room. Type / for Hub commands like /whos-on; only you see the answer.',
				place: 'bottom'
			},
			{
				target: 'chat-composer',
				title: 'Write a message',
				body: 'Type and send; @ and a first name mentions someone. Unsent words wait here, even on another device.',
				place: 'top'
			},
			{
				target: 'chat-picture',
				title: 'Add pictures, files and more',
				body: 'Pictures, files, a poll, an event or a new thread. Describe a picture for screen readers; locations are taken off.',
				place: 'top'
			},
			{
				target: 'chat-settings',
				title: 'Chat settings',
				body: 'How messages look, what reaches you from each room, who may message you, and your keys.',
				place: 'top'
			}
		]
	}
];
