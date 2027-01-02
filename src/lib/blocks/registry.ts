// Every block type in plain words, with its fields: the page editor builds its form
// from this, and validate.ts checks stored pages against it. Add a row here with every new
// block type (DESIGN.md "How to add a block").
import {
	CREWS,
	FIGURE_KEYS,
	FOLDS,
	GALLERY_SIZES,
	GUIDE_FOLDS,
	HUB_SCREENS,
	JOB_KEYS,
	LEADER_GROUPS,
	NEWS_TONES,
	SPANS,
	type BlockType
} from './types';
import { BAND_JOBS } from '#lib/band-jobs.js';
import { FORM_TEAMS, PUBLIC_TEAMS } from '#lib/content/teams.js';
import { CREDIT_MAX, QUOTE_MAX, VOICES_MAX } from './voices';

export type FieldKind =
	| 'text'
	| 'longtext'
	| 'inline'
	| 'lines'
	| 'link'
	| 'links'
	| 'photo'
	| 'video'
	| 'media'
	| 'number'
	| 'select'
	| 'items';

export type Field = {
	name: string;
	label: string;
	kind: FieldKind;
	/** select: the only values allowed; lines: each line must be one of these. */
	options?: readonly string[];
	/** link may be null, select may be left out (span). */
	optional?: boolean;
	/** items: the fields of each item. */
	of?: Field[];
	/** items and lines: the most allowed; number: the largest value; text: the most characters. */
	max?: number;
	/** number: the smallest value. */
	min?: number;
	/** The section styles that draw it, list items too. The editor hides it for the others. */
	styles?: readonly string[];
	/** Its label in one style, where the plain one would mislead (a step is a question in "faq"). */
	labels?: Readonly<Record<string, string>>;
	/** The field may be missing altogether (added after pages were stored). */
	leaveOut?: true;
	/** text: the words are a link address (checked like a link). */
	address?: true;
	/** Kept in an editor of its own, whose words win over the page's copy: the form leaves it out. */
	elsewhere?: true;
	/** items: where each item's `elsewhere` words are kept. `by` is the item field that names it. */
	home?: { by: string; href: string };
	help?: string;
};

export type BlockSpec = { label: string; help: string; fields: Field[] };

const t = (name: string, label: string, help?: string): Field => ({
	name,
	label,
	kind: 'text',
	help
});
const long = (name: string, label: string, help?: string): Field => ({
	name,
	label,
	kind: 'longtext',
	help
});
const inline = (name: string, label: string, help?: string): Field => ({
	name,
	label,
	kind: 'inline',
	help
});
const sel = (name: string, label: string, options: readonly string[], optional = false): Field => ({
	name,
	label,
	kind: 'select',
	options,
	optional
});
const link = (name: string, label: string, optional = false): Field => ({
	name,
	label,
	kind: 'link',
	optional
});
const photo = (name: string, label: string): Field => ({ name, label, kind: 'photo' });
const video = (name: string, label: string, help?: string): Field => ({
	name,
	label,
	kind: 'video',
	leaveOut: true,
	help
});
/** A library photo or video: `media:<id>`. Must be public ready, checked on save and on load. */
const media = (name: string, label: string, help?: string): Field => ({
	name,
	label,
	kind: 'media',
	help
});
const num = (name: string, label: string, min: number, max: number, help?: string): Field => ({
	name,
	label,
	kind: 'number',
	min,
	max,
	leaveOut: true,
	help
});
const items = (name: string, label: string, of: Field[], max?: number, help?: string): Field => ({
	name,
	label,
	kind: 'items',
	of,
	max,
	help
});
/** A field added after pages were stored: stored copies without it still pass. */
const later = (f: Field): Field => ({ ...f, leaveOut: true });
/** A job's words: kept in Job wording, so every page says the same thing about a job. */
const kept = (f: Field): Field => ({ ...f, elsewhere: true });
const jobItems = (label: string, of: Field[]): Field => ({
	...items(
		'jobs',
		label,
		of,
		undefined,
		'Here you pick the jobs, their order and their pictures. What each one says is kept once, for every page.'
	),
	home: { by: 'key', href: '/admin/content/jobs/' }
});
const styled = (styles: readonly string[], f: Field): Field => ({ ...f, styles });
const span = sel('span', 'How wide on the home page', SPANS, true);
const fact = [t('title', 'Label'), long('text', 'Sentence')];
/** The guide styles that can fold to one row, and every style that is a plain list with a heading. */
const FOLDED_GUIDES = ['byJob', 'creative', 'general'];
const LISTED_GUIDES = [...FOLDED_GUIDES, 'startHere', 'index'];

export const BLOCKS: Record<BlockType, BlockSpec> = {
	hero: {
		label: 'Page top',
		help: 'The title and opening words. "Photo" is the big home picture; "Page" is a plain header.',
		fields: [
			sel('variant', 'Style', ['photo', 'page', 'reel', 'film', 'plate', 'cover']),
			t('title', 'Title'),
			long(
				'lede',
				'Opening words',
				'Leave {streamTimes} where the service times go: they fill in by themselves.'
			),
			styled(['photo', 'page', 'film', 'plate', 'cover'], photo('photo', 'Picture')),
			styled(['photo', 'reel', 'film', 'plate', 'cover'], {
				name: 'buttons',
				label: 'Button, then a plain link',
				kind: 'links'
			}),
			styled(['page'], {
				name: 'badges',
				label: 'Small labels (the first is green)',
				kind: 'lines'
			}),
			styled(['photo'], sel('sunday', 'This Sunday card beside it', ['show', 'hide'])),
			styled(
				['reel'],
				later(
					t('knockout', 'Giant words', 'The footage plays through these letters. Keep it short.')
				)
			),
			styled(
				['reel', 'film'],
				video(
					'video',
					'Video, wide',
					'A wide (16:9) clip from Pictures. Leave empty to use the pictures instead.'
				)
			),
			styled(
				['reel', 'film'],
				video('videoTall', 'Video, tall (phones)', 'A tall (9:16) clip from Pictures. Optional.')
			),
			styled(
				['reel'],
				later(items('stills', 'Pictures for the reel (up to 8)', [photo('photo', 'Picture')], 8))
			),
			styled(['reel'], later(sel('jobs', 'Strip of the AV jobs under it', ['show', 'hide']))),
			styled(['film'], later(sel('chapters', 'Team strip at the foot', ['teams', 'none'], true))),
			styled(
				['film'],
				video(
					'chapterAv',
					'Chapter clip, AV Team',
					'A wide clip from Pictures. The chapters need all three clips; otherwise the single film plays.'
				)
			),
			styled(['film'], video('chapterCreative', 'Chapter clip, Creative team')),
			styled(['film'], video('chapterWorship', 'Chapter clip, Worship')),
			styled(
				['plate'],
				later(
					items(
						'marks',
						'Jobs named under the title (up to 4)',
						[
							sel('job', 'Job', JOB_KEYS),
							t('text', 'One short line'),
							{ ...t('href', 'Link'), address: true }
						],
						4
					)
				)
			),
			styled(
				['cover'],
				later(
					items(
						'ways',
						'Ways in named under the title (up to 3)',
						[
							t('label', 'Name'),
							t('text', 'One short line'),
							{ ...t('href', 'Link'), address: true }
						],
						3
					)
				)
			)
		]
	},
	jobCards: {
		label: 'The jobs',
		help: 'Cards that open the jobs page, or the jobs page tabs with a few guides below.',
		fields: [
			sel('variant', 'Style', ['cards', 'fan', 'tabs', 'story', 'carousel']),
			t(
				'title',
				'Heading',
				'In the tabs style, leave {job} where the job goes: the job of the open tab fills in by itself.'
			),
			long('lede', 'Words under the heading'),
			link('link', 'Link beside the heading', true),
			styled(['tabs'], t('timeNote', 'Said after the time it asks')),
			jobItems('Jobs', [
				sel('key', 'Job', JOB_KEYS),
				t('name', 'Name'),
				kept(long('text', 'What it is (cards show the first sentence)')),
				kept(t('time', 'Time it asks')),
				kept(long('when', 'On a Sunday')),
				kept(long('need', 'What you need to know')),
				kept(t('cta', 'Button')),
				photo('photo', 'Picture'),
				kept(later(long('why', 'Why people do it (story style)', 'One or two sentences.'))),
				kept(later(long('learn', 'What you learn (story style)', 'One or two sentences.'))),
				later(
					styled(
						['cards', 'story', 'carousel'],
						media(
							'clip',
							'Short clip over the picture',
							'A video from Pictures with its release. Leave out to show the picture.'
						)
					)
				)
			]),
			later(
				styled(
					['fan'],
					items(
						'panels',
						'Solid panels between the cards',
						[t('big', 'Big figure'), t('text', 'Short phrase')],
						6
					)
				)
			),
			span
		]
	},
	openRoles: {
		label: 'Where we need people',
		help: 'Live from the schedule: how many of the next eight Sundays each job still needs someone.',
		fields: [
			sel('variant', 'Style', ['card', 'line'], true),
			t('title', 'Heading'),
			t('figure', 'Beside the heading'),
			link('link', 'Link beside the heading', true),
			inline(
				'coveredText',
				'When every job is covered',
				'Leave {job} where the job goes: the job with the fewest trained people fills in by itself.'
			),
			inline(
				'neededText',
				'When there are gaps',
				'Leave {job} where the job goes: the job that needs the most help fills in by itself.'
			),
			link('button', 'Button'),
			span
		]
	},
	thisSunday: {
		label: 'This Sunday',
		help: 'Live from the schedule: what is on now and next.',
		fields: [sel('variant', 'Style', ['onAir']), span]
	},
	photo: {
		label: 'Photo and words',
		help: 'A picture beside a heading, a paragraph and links.',
		fields: [
			sel('variant', 'Style', ['story']),
			photo('photo', 'Picture'),
			t('title', 'Heading'),
			long('text', 'Paragraph'),
			items('rows', 'Links', [
				t('title', 'Title'),
				t('meta', 'Under the title'),
				{ ...t('href', 'Goes to'), address: true }
			]),
			span
		]
	},
	text: {
		label: 'Text',
		help: 'One paragraph on a soft tinted card. Bold, slanted and links are allowed.',
		fields: [sel('variant', 'Style', ['tint']), inline('text', 'Paragraph'), span]
	},
	steps: {
		label: 'Steps',
		help: 'A timeline of the week, an open-one-at-a-time list, a row of facts, or questions and answers.',
		fields: [
			sel('variant', 'Style', ['timeline', 'accordion', 'facts', 'faq', 'day', 'stack', 'process']),
			later(styled(['facts', 'faq', 'day', 'stack', 'process'], t('title', 'Heading'))),
			{
				...items('items', 'Steps', [
					{ ...t('title', 'Title'), labels: { faq: 'Question' } },
					{ ...long('text', 'Words'), labels: { faq: 'Answer' } },
					styled(['timeline', 'accordion'], t('meta', 'When, or how much it asks')),
					later(
						styled(['stack'], {
							name: 'points',
							label: 'What happens (up to 4 short lines)',
							kind: 'lines',
							max: 4
						})
					),
					later(
						styled(['stack'], sel('screen', 'Drawn phone over the picture', HUB_SCREENS, true))
					),
					later(
						styled(
							['stack'],
							t(
								'place',
								'Where',
								'Leave {rooms} where the service rooms go: they fill in by themselves. Empty shows no Where.'
							)
						)
					),
					later(
						styled(['stack'], {
							...t(
								'find',
								'How to find us',
								'One sentence of directions, shown under Where. Leave it empty to show nothing.'
							),
							max: 160
						})
					),
					styled(['timeline', 'accordion'], t('icon', 'Icon')),
					styled(['timeline'], {
						name: 'tags',
						label: 'Who (the first sets the colour)',
						kind: 'lines',
						options: CREWS
					}),
					styled(['accordion', 'stack', 'day'], photo('photo', 'Picture')),
					styled(['accordion'], link('link', 'Button', true)),
					later(
						styled(
							['stack', 'day'],
							t('time', 'Time of day', 'For example 9:15. {streamTimes} fills in by itself.')
						)
					)
				]),
				labels: { faq: 'Questions' }
			},
			styled(['timeline'], t('asideTitle', 'Side card heading')),
			styled(['timeline'], long('asideText', 'Side card words')),
			styled(
				['timeline'],
				t(
					'endText',
					'Last line',
					'Leave {liveTime} where the time goes: the streamed service time fills in by itself.'
				)
			),
			{
				...styled(['accordion', 'faq', 'process'], inline('note', 'Words under the heading')),
				labels: { accordion: 'Note under the list' }
			},
			styled(['accordion'], t('ask', 'Said in a step with no button')),
			later(styled(['faq'], photo('photo', 'Picture beside the heading'))),
			later(
				styled(
					['faq'],
					sel('faces', 'Who to look for: leaders’ faces under those words', LEADER_GROUPS, true)
				)
			),
			span
		]
	},
	quote: {
		label: 'Quote',
		help: 'A few words someone said, and who said it.',
		fields: [long('text', 'Quote'), t('cite', 'Who said it'), span]
	},
	cta: {
		label: 'Come and try it',
		help: 'The prompt at the foot of a page: three facts and one button.',
		fields: [
			t('title', 'Heading'),
			long('lede', 'Words under the heading'),
			items('facts', 'Facts', fact),
			link('button', 'Button'),
			sel('emphasis', 'Button style', ['primary', 'secondary']),
			t('ask', 'Line beside the button'),
			sel('spacing', 'Room above', ['normal', 'extra']),
			later(t('marquee', 'Words drifting across the band (leave empty for none)'))
		]
	},
	tryForm: {
		label: 'Try a Sunday form',
		help: 'The sign-up form with words beside it.',
		fields: [
			sel('variant', 'Style', ['home', 'page', 'closing']),
			// Which team's jobs the form offers first; all = a team step first (2026-12-09).
			sel('team', 'Whose jobs the form offers', FORM_TEAMS, true),
			t('title', 'Heading'),
			long('lede', 'Words under the heading'),
			{ ...items('items', 'Facts', fact), labels: { page: 'Steps' } },
			styled(['page'], photo('photo', 'Picture')),
			styled(['page'], t('formTitle', 'Form heading')),
			later(
				styled(
					['closing'],
					media(
						'backdrop',
						'Picture or clip behind the form',
						'Leave empty for a picture of church life; one without its release shows the plain panel.'
					)
				)
			)
		]
	},
	video: {
		label: 'Live stream',
		help: 'The live stream player and a card for when it does not show.',
		fields: [
			t('stageTitle', 'Without a player: big link'),
			t('stageText', 'Without a player: words'),
			t('sideTitle', 'Card heading'),
			long('sideText', 'Card words'),
			{ name: 'buttons', label: 'Live stream, past services, YouTube', kind: 'links' },
			long('note', 'Small print')
		]
	},
	verse: {
		label: 'Verse of the day',
		help: 'A Bible verse. The NRSV notice always shows with it.',
		fields: [t('title', 'Heading'), long('text', 'Verse'), t('reference', 'Reference'), span]
	},
	guides: {
		label: 'Guides',
		help: 'Free videos and courses from the guides list.',
		fields: [
			sel('variant', 'Which', [
				'starters',
				'startHere',
				'byJob',
				'general',
				'fly',
				'creative',
				'index'
			]),
			t('title', 'Heading'),
			styled(LISTED_GUIDES, long('lede', 'Words under the heading')),
			styled(['starters'], t('figure', 'Beside the heading')),
			styled(['starters', ...LISTED_GUIDES], link('link', 'Link beside the heading', true)),
			later(
				styled(
					['fly'],
					t(
						'statement',
						'Centred statement',
						'Holds in the middle of the screen, then fades as the video cards fly in. Empty shows the usual words.'
					)
				)
			),
			later(styled(FOLDED_GUIDES, sel('fold', 'How it shows', GUIDE_FOLDS, true))),
			later(
				styled(
					FOLDED_GUIDES,
					photo('photo', 'Picture, when it shows as a row with its picture (empty: the usual one)')
				)
			),
			span
		]
	},
	moments: {
		label: 'Moments showcase',
		help: 'A dark full-screen stage: photos arrive in columns, one grows into a featured moment, and you can step through them. Only pictures and videos marked ready for the public show.',
		fields: [
			t('title', 'Heading (read by screen readers, small on screen)'),
			items(
				'items',
				'Photos and videos',
				[
					media('media', 'Photo or video', 'A photo or video from Pictures with its release.'),
					t('caption', 'Caption', "Leave empty to use the picture's own description.")
				],
				40
			),
			num(
				'featured',
				'How many are featured (the strip and the steps)',
				1,
				12,
				'The first few items. Leave empty for 8.'
			),
			later(sel('layout', 'How it looks', ['band', 'strip', 'gallery'], true)),
			later(sel('index', 'Index of the year (gallery only)', ['hide', 'show'], true))
		]
	},
	manifesto: {
		label: 'Manifesto',
		help: 'A full-screen photo, then a pale panel rises over it and a few big sentences darken as you scroll.',
		fields: [
			photo('photo', 'Picture'),
			{
				name: 'lines',
				label: 'Sentences (up to 5, one paragraph each)',
				kind: 'lines',
				max: 5
			}
		]
	},
	news: {
		label: 'What the team is up to',
		help: 'Short news items, each with a date or label and an optional link.',
		fields: [
			t('title', 'Heading'),
			items('items', 'Items', [
				t('when', 'When'),
				sel('tone', 'Colour', NEWS_TONES),
				long('text', 'Words'),
				link('link', 'Link', true)
			]),
			span
		]
	},
	deskTour: {
		label: 'Tour of the desk',
		help: 'The drawings of the booth table.',
		fields: [
			t('title', 'Heading'),
			long('lede', 'Words under the heading'),
			later(sel('fold', 'How it shows', FOLDS, true))
		]
	},
	gallery: {
		label: 'Photo gallery',
		help: 'Two to nine pictures: a mosaic on a computer, a swipe row on a phone, and a bigger view when one is tapped. Captions never name a person.',
		fields: [
			t('title', 'Heading'),
			long('lede', 'Words under the heading'),
			items(
				'items',
				'Pictures (2 to 9, the first is the big one)',
				[
					photo('photo', 'Picture'),
					t('caption', 'Caption'),
					sel('size', 'Shape on a computer', GALLERY_SIZES)
				],
				9
			)
		]
	},
	statement: {
		label: 'Big statement',
		help: 'A small label, up to four big lines and a closing line, with up to four pictures.',
		fields: [
			t('eyebrow', 'Small label above'),
			{ name: 'lines', label: 'Lines (up to 4)', kind: 'lines', max: 4 },
			t('closing', 'Closing line'),
			later(items('photos', 'Pictures (up to 4)', [photo('photo', 'Picture')], 4))
		]
	},
	hubPreview: {
		label: 'A look inside the hub',
		help: 'Up to three short steps and up to four drawn screens of the signed-in hub. Nothing real is shown.',
		fields: [
			sel('variant', 'Style', ['stage', 'cards'], true),
			t('title', 'Heading'),
			long('lede', 'Words under the heading'),
			items(
				'steps',
				'Steps (up to 3)',
				[
					...fact,
					later({
						...t(
							'when',
							'When it happens',
							'A few words beside the number, such as "A few Sundays". 40 characters at most.'
						),
						max: 40
					}),
					later({
						name: 'points',
						label: 'What you get (up to 3 short lines)',
						kind: 'lines',
						max: 3,
						styles: ['cards']
					})
				],
				3
			),
			items(
				'screens',
				'Screens (up to 4)',
				[sel('screen', 'Which screen', HUB_SCREENS), t('caption', 'Caption')],
				4
			),
			later(styled(['cards'], t('tourTitle', 'Heading over "Inside the app"'))),
			later(
				styled(
					['cards'],
					items(
						'tour',
						'Inside the app (up to 6)',
						[
							sel('screen', 'Which screen', HUB_SCREENS),
							t('title', 'Name'),
							long('text', 'What it does')
						],
						6
					)
				)
			),
			t('note', 'Small note below'),
			later(
				styled(
					['cards'],
					items('photos', 'Pictures behind the cards (up to 3)', [photo('photo', 'Picture')], 3)
				)
			)
		]
	},
	voices: {
		label: 'What volunteers say',
		help: 'Real quotes from people on the team, shown one at a time in large type with Previous and Next. The section stays off the page until there is at least one quote. Only words someone really said, with their say-so; never a child.',
		fields: [
			t('title', 'Small heading over the quotes'),
			later(photo('photo', 'Picture beside the quotes (optional)')),
			items(
				'items',
				`Quotes (up to ${VOICES_MAX})`,
				[
					{
						...long(
							'quote',
							'What they said',
							'Their own words, one or two sentences. Leave out the quote marks: the page adds them.'
						),
						max: QUOTE_MAX
					},
					{
						...t(
							'role',
							'Who said it',
							'Shown under the quote exactly as you type it: a first name, or a job and how long, for example "Sound, joined this year". Never a surname, never a child. Leave empty to show the quote alone.'
						),
						max: CREDIT_MAX
					}
				],
				VOICES_MAX
			)
		]
	},
	bench: {
		label: 'Who does each job',
		help: 'Live from the hub: how many people can do each job, as counts. Never a name.',
		fields: [
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			t('wantedText', 'Beside a job with fewer than three people', 'For example "Help wanted".'),
			t('roomText', 'Beside every other job', 'For example "Room for more".'),
			link('button', 'Link under the list', true)
		]
	},
	figures: {
		label: 'Numbers',
		help: 'Three or four very large totals on ruled rows. Two are live from the hub (trainings complete and under way, added up across the AV jobs); two are fixed (jobs to try, teams). Counts only, never a name.',
		fields: [
			t('eyebrow', 'Small label'),
			t('title', 'Heading'),
			items(
				'items',
				'Numbers (up to 4)',
				[sel('figure', 'Which number', FIGURE_KEYS), t('label', 'Words beside it')],
				4
			),
			t('note', 'Small note under the rows')
		]
	},
	shadowSundays: {
		label: 'Sundays you could shadow',
		help: 'Live from the schedule: the next ordinary Sundays, dates and times only. Each one opens the "Try a Sunday" form with that date.',
		fields: [
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			num('count', 'How many Sundays', 2, 8),
			t('emptyText', 'When the schedule has no dates yet'),
			link('button', 'Link under the dates')
		]
	},
	controlRoom: {
		label: 'Signal path and job deck',
		help: 'How a Sunday flows through the team, drawn as a path, with the jobs in a framed deck under it: one job in focus at a time, its words, picture and the live counts of people trained and learning (counts only, never a name). Pressing a station on the path brings that job into focus.',
		fields: [
			later(t('eyebrow', 'Small label')),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items(
				'stages',
				'Stages of the path, in order (up to 12)',
				[
					t('label', 'Name'),
					t('text', 'Short readout line'),
					later(
						sel(
							'job',
							'Which job it is (leave empty for a source or an output)',
							['', ...JOB_KEYS],
							true
						)
					),
					later(t('lane', 'Lane (stages in a row share one name, for example Sound)'))
				],
				12
			),
			jobItems('Jobs in the deck', [
				sel('key', 'Job', JOB_KEYS),
				t('name', 'Name'),
				kept(long('text', 'What it is')),
				kept(t('time', 'Time it asks')),
				kept(long('when', 'On a Sunday')),
				kept(long('need', 'What you need to know')),
				kept(t('cta', 'Button')),
				photo('photo', 'Picture'),
				kept(later(long('why', 'Why people do it', 'One or two sentences.'))),
				kept(later(long('learn', 'What you learn', 'One or two sentences.'))),
				later(
					media(
						'clip',
						'Short clip over the picture',
						'A video from Pictures with its release. Leave out to show the picture.'
					)
				)
			]),
			later(
				t(
					'wantedText',
					'Beside a job with fewer than three trained people',
					'For example "Help wanted".'
				)
			)
		]
	},
	firstSunday: {
		label: 'Your first Sunday',
		help: 'One section: what happens before, on the day and after, the next open Sundays from the schedule (dates and times only, live), and the path that follows. Each date opens the "Try a Sunday" form.',
		fields: [
			later(t('eyebrow', 'Small label')),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items(
				'steps',
				'The parts of the first Sunday (up to 4)',
				[
					t('title', 'Name'),
					long('text', 'Words'),
					later({ name: 'points', label: 'Short lines (up to 4)', kind: 'lines', max: 4 }),
					later(
						t(
							'meta',
							'Small line of facts',
							'Leave {streamTimes} and {rooms} where the times and rooms go: they fill in by themselves.'
						)
					)
				],
				4
			),
			t('datesTitle', 'Heading over the dates'),
			num('count', 'How many Sundays', 2, 8),
			t('emptyText', 'When the schedule has no dates yet'),
			link('button', 'Link under the dates'),
			t('pathTitle', 'Heading over the path that follows'),
			items(
				'path',
				'The path that follows (up to 4)',
				[t('title', 'Name'), t('when', 'When'), long('text', 'Words')],
				4
			)
		]
	},
	portfolio: {
		label: 'Selected work',
		help: "The team's photographs on an uneven grid, each with a small number and a plain caption. Choosing one opens it large with Previous and Next. A caption says what it is and when (an event and the season), never who is in it. Pictures come from the library and only ones that are ready to show appear.",
		fields: [
			later(t('eyebrow', 'Small label')),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items(
				'items',
				'Pictures (up to 24)',
				[
					photo('photo', 'Picture'),
					t('caption', 'What it is'),
					later(t('when', 'When (the event and the season)'))
				],
				24
			)
		]
	},
	filmStrip: {
		label: 'Contact sheet of clips',
		help: 'A row of short clips: one large frame plays at a time with a Pause button, the rest wait as stills. Nothing plays with sound, and nothing plays by itself for people who asked for less motion or to save data.',
		fields: [
			later(t('eyebrow', 'Small label')),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items(
				'items',
				'Clips (up to 12)',
				[
					media('media', 'Clip', 'A video from Pictures with its release.'),
					t('caption', 'What it is (leave empty to use its own description)')
				],
				12
			)
		]
	},
	jobPair: {
		label: "What you'd do (two jobs facing)",
		help: 'Two jobs side by side in their colours: what a shoot is like, the kit, what you learn, the time it asks, and a Try link that opens the form with the team and that job picked.',
		fields: [
			later(t('eyebrow', 'Small label')),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items(
				'columns',
				'The jobs (two)',
				[
					sel('job', 'Job', JOB_KEYS),
					t('heading', 'Heading'),
					long('text', 'What it is'),
					items('facts', 'Short facts (up to 4)', [t('label', 'Label'), long('text', 'Words')], 4),
					t('cta', 'Button')
				],
				3
			)
		]
	},
	lineups: {
		label: 'Line-ups (band and choir)',
		help: 'Two billed line-ups side by side, like a concert programme: the parts (instruments and voices, never people), what each asks, and a Try link that opens the form with the Worship team and that choice picked.',
		fields: [
			later(t('eyebrow', 'Small label')),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			later(t('wantedText', 'The word beside a part that is wanted', 'Usually "Wanted".')),
			items(
				'items',
				'Line-ups (two)',
				[
					t('title', 'Name'),
					t('kicker', 'Which service it plays in'),
					long('text', 'What it asks'),
					items(
						'parts',
						'Parts (up to 10)',
						[
							t('name', 'Instrument or voice'),
							t('text', 'One short line'),
							later(sel('wanted', 'Say "Wanted" beside it', ['wanted'], true))
						],
						10
					),
					sel('job', 'Choice the form opens with', [...BAND_JOBS]),
					t('cta', 'Button')
				],
				3
			)
		]
	},
	runningOrder: {
		label: 'Running order of the week',
		help: 'The week as the order of a programme: a time or a moment on the left, what happens on the right, on ruled rows. Name a Sunday service and its time and room fill in by themselves from the schedule.',
		fields: [
			later(t('eyebrow', 'Small label')),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items(
				'items',
				'Rows (up to 8)',
				[
					t('when', 'When (shown when no service is named)'),
					later(sel('service', 'A Sunday service', ['first', 'second'], true)),
					t('title', 'What'),
					long('text', 'A line about it')
				],
				8
			),
			later(inline('note', 'One line under the rows'))
		]
	},
	teams: {
		label: 'The three teams',
		help: 'The AV Team, the Creative team and Worship side by side, each with a picture, a short clip, its jobs and a link to its page. Wide screens open the one you point at.',
		fields: [
			t('eyebrow', 'Small label'),
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items(
				'items',
				'Teams (three)',
				[
					sel('team', 'Team', PUBLIC_TEAMS),
					t('title', 'Name'),
					long('text', 'What it does'),
					{ name: 'points', label: 'Jobs (up to 7)', kind: 'lines' },
					t('time', 'Time it asks'),
					photo('photo', 'Picture'),
					later(
						media(
							'clip',
							'Short clip over the picture',
							'A video from Pictures with its release. Leave out to show the picture.'
						)
					),
					link('link', 'Its page')
				],
				3
			)
		]
	},
	perks: {
		label: 'What you get',
		help: 'What a volunteer takes away, for teenagers and their parents. The first card is the big one.',
		fields: [
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			items('items', 'Cards (up to 6)', fact, 6),
			sel('art', 'Drawing in the big card', ['booth'], true),
			link('link', 'Link under the cards', true)
		]
	},
	sermons: {
		label: 'Latest sermons',
		help: 'Live from Subsplash: the latest sermons and the next live stream. It shows only while the Subsplash feed is on in Links and checks and has read something; until then the page goes without it.',
		fields: [
			t('title', 'Heading'),
			inline('lede', 'Words under the heading'),
			num('count', 'How many sermons', 1, 6),
			link('link', 'Link under the sermons', true)
		]
	},
	liveStage: {
		label: 'Live player',
		help: 'The live stream player while a service is on or about to start. The rest of the week the stage shows the picked recent service, with the recent services beside it (read from Subsplash when that feed is on), or a clear "off air" panel when it is not. The player address is in Links and checks.',
		fields: [
			t('liveTitle', 'Over the player while a service is on'),
			t('offTitle', 'Off air: heading'),
			long('offText', 'Off air: words'),
			{
				name: 'buttons',
				label: 'Past services, then other links',
				kind: 'links',
				max: 3
			},
			long('note', 'Small print'),
			later(t('recentTitle', 'Recent services: heading')),
			later(long('recentText', 'Recent services: words under the heading'))
		]
	},
	signIn: {
		label: 'Sign in',
		help: 'For people on a team, and a card for everyone else.',
		fields: [
			t('title', 'Heading'),
			long('text', 'Words'),
			{ name: 'perks', label: 'What they get', kind: 'lines' },
			link('button', 'Button'),
			t('otherTitle', 'Second card heading'),
			long('otherText', 'Second card words'),
			link('otherButton', 'Second card button')
		]
	}
};

export const BLOCK_TYPES = Object.keys(BLOCKS) as BlockType[];
