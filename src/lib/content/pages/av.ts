// The AV Team page (/av), as blocks: what home was until the three-team front door (2026-12-09),
// in the same story: the hero, why it matters (#why), the four AV jobs (#jobs), the hub's path
// (#path), a first Sunday (#sunday), pictures (#moments), voices (#team, hidden until there are
// quotes), questions (#questions), open roles (#roles) and the sign-up form (#join). The block ids
// are the page's anchors and old home addresses land on them (moved.ts AV_HASHES): keep them.
import { mediaRef } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { tryHref } from '../involved';
import { photos } from '../photos';
import { facts, step, stepsExtras, storyJobItems } from './shared';

/**
 * The moments showcase's items, in the library (`life-*` since 2026-12-03, the two `moment-*`
 * from the first set): a year of Crestview, not one weekend. Twenty photos from eight services
 * and events with a clip as every third item: 30 tiles, all the gallery layout shows (GALLERY_MAX). Captions stay empty on purpose:
 * the renderer falls back to the library's own alt text.
 */
const MOMENT_PHOTOS = [
	'life-easter-04',
	'life-vbs-02',
	'life-ash-01',
	'life-shoebox-05',
	'moment-04',
	'life-vbs-23',
	'life-maundy-03',
	'life-fair-03',
	'life-souper-03',
	'life-vbs-19',
	'life-ash-06',
	'life-easter-03',
	'life-vbs-16',
	'life-shoebox-02',
	'life-sunday-01',
	'life-vbs-31',
	'moment-08',
	'life-souper-01',
	'life-fair-05',
	'life-vbs-33'
];
const MOMENT_CLIPS = [
	'sponge-relay',
	'violin',
	'noodle-pass',
	'choir-row',
	'tree-star',
	'kids-dancing',
	'advent-wreath',
	'shoebox-car',
	'percussion',
	'steeple'
];
export function momentItems() {
	const items: { media: string; caption: string }[] = [];
	MOMENT_PHOTOS.forEach((id, i) => {
		items.push({ media: `media:${id}`, caption: '' });
		if (i % 2 === 1 && MOMENT_CLIPS[(i - 1) / 2])
			items.push({ media: `media:life-clip-${MOMENT_CLIPS[(i - 1) / 2]}`, caption: '' });
	});
	return items;
}

export function avPage(): PageMeta {
	return {
		seo: {
			title: 'AV Team',
			description:
				'The Crestview AV Team runs the sound, the screens, the live stream and the cameras on Sunday. Come and try a Sunday: no experience needed.',
			image: null
		},
		blocks: [
			{
				id: 'hero',
				type: 'hero',
				variant: 'film',
				title: 'Help Sunday happen',
				lede: 'The AV Team runs the sound, the screens, the live stream and the cameras at Crestview. No experience needed: you learn it one Sunday at a time, with someone beside you.',
				photo: mediaRef(photos.hero),
				buttons: [{ label: 'Try a Sunday', href: tryHref }],
				badges: [],
				sunday: 'show',
				knockout: 'Make Sunday happen',
				// In the live library (recut 2026-12-03, new ids because media files are cached for a year);
				// in fixture mode they resolve to null and the stills play.
				video: 'media:hub-hero-16x9-v2',
				videoTall: 'media:hub-hero-9x16-v2',
				stills: [
					...[photos.hero, photos.sound, photos.pp, photos.stream].map(mediaRef),
					// A full room on a Sunday, in place of the people chatting in their seats (2026-12-09).
					'media:life-sunday-03',
					mediaRef(photos.christmasEve)
				].map((photo) => ({ photo })),
				jobs: 'show'
			},
			{
				id: 'why',
				type: 'statement',
				eyebrow: 'Why it matters',
				lines: [
					'Someone at the back **catches the sermon** because of the sound desk.',
					'The room **sings together** because the words are on the screen.',
					'A family who could not come **still shares the service.**'
				],
				closing: 'That is the AV Team.',
				photos: [photos.sound, photos.pp, photos.stream].map((p) => ({ photo: mediaRef(p) }))
			},
			{
				id: 'jobs',
				type: 'jobCards',
				variant: 'carousel',
				title: 'Four jobs. Pick the one that sounds like you.',
				lede: 'What each job is, why it matters and how long it takes to learn.',
				link: { label: 'Photos or video instead? Meet the Creative team', href: '/creative' },
				timeNote: '',
				// The story cards draw name, text, why, learn, time and picture only; the fan and tab
				// fields stay empty so the stored page stays small.
				jobs: storyJobItems(['av']).map((j) => ({ ...j, when: '', need: '', cta: '' }))
			},
			{
				id: 'bench',
				type: 'bench',
				title: 'Who does each job',
				lede: 'How many people can do each Sunday job, counted from our rota. Where it says **help wanted**, one more person makes a real difference.',
				wantedText: 'Help wanted',
				roomText: 'Room for more',
				// No link: the hero and the closing form carry "Try a Sunday".
				button: null
			},
			{
				id: 'path',
				type: 'hubPreview',
				variant: 'cards',
				title: 'You will never be guessing.',
				lede: 'There is a path for every job, and the team has its own app that walks you through it.',
				steps: [
					{
						title: 'Watch',
						when: 'At home, any time',
						text: 'A short lesson at home, whenever suits you.',
						points: [
							'Lessons of a few minutes, one idea each',
							'A quick question to check it stuck',
							'Go back to any lesson whenever you like'
						]
					},
					{
						title: 'Shadow',
						when: 'A few Sundays',
						text: 'A few Sundays beside someone who knows the job.',
						points: [
							'Your path shows what comes next',
							'A leader signs off each Sunday step',
							'No rush: shadow until you feel ready'
						]
					},
					{
						title: 'Run it',
						when: 'When you are ready',
						text: 'Your turn, with everything you need on your phone.',
						points: [
							'Your job, your time and who is on with you',
							'A checklist you tick as you go',
							'Quick help on your phone if something goes wrong'
						]
					}
				],
				screens: [
					{ screen: 'path', caption: 'Your path lights up as you go.' },
					{
						screen: 'lesson',
						caption: 'Short lessons, one idea each, with a quick question at the end.'
					},
					// The cards style takes lesson and path by name, then the third by position: keep
					// live third so "Run it" shows the order of service.
					{ screen: 'live', caption: 'On the day: the order of service on your phone.' },
					{ screen: 'badges', caption: 'Badges for what you have learned. Nobody is ranked.' }
				],
				tourTitle: 'Inside the app',
				tour: [
					{
						screen: 'sundays',
						title: 'Your Sundays',
						text: "Every Sunday you are on, in one list. Tap I'll be there so the leaders know."
					},
					{
						screen: 'cover',
						title: "Can't make it?",
						text: 'Say so in the app. It shows who could cover, and a leader asks them for you.'
					},
					{
						screen: 'help',
						title: "Something's wrong?",
						text: 'Quick cards for the usual problems, step by step, and who to grab if it is still stuck.'
					},
					{
						screen: 'practice',
						title: 'Practice',
						text: 'Short drills on a drawn copy of the desk. Find the right control before you touch the real one.'
					},
					{
						screen: 'badges',
						title: 'Levels and badges',
						text: 'Badges for what you have learned. You only ever see your own, and nobody is ranked.'
					}
				],
				note: "What you see here is the team's own hub, shown with made-up names."
				// No photos: the cards style falls back to CARD_PHOTOS (keeps home's default small).
			},
			{
				id: 'sunday',
				type: 'steps',
				variant: 'stack',
				title: 'Your first Sunday',
				items: [
					step({
						title: 'Before',
						text: 'Send the form. A leader replies, and you pick a Sunday that suits you.',
						points: [
							'A leader writes back to you',
							'You choose the Sunday and the job to watch',
							'You get a short welcome: when to arrive and who meets you'
						],
						screen: 'welcome',
						photo: 'media:life-easter-05'
					}),
					step({
						title: 'On the day',
						text: 'Sit beside the person doing the job. Watch, ask anything, and try one small thing.',
						points: [
							'Someone meets you and shows you the booth',
							'You see their checklist on their phone as they work',
							'Nobody hands you the desk on day one'
						],
						time: '{streamTimes}',
						place: '{rooms}',
						photo: 'media:life-ash-02'
					}),
					step({
						title: 'After',
						text: 'No pressure. If you liked it, you get your own sign-in and your path.',
						points: [
							'Not for you? That is fine, nobody chases you',
							'If you want more, your path starts with short lessons',
							'Shadow again whenever it suits you'
						],
						photo: 'media:life-easter-07'
					})
				],
				...stepsExtras
			},
			{
				id: 'shadow',
				type: 'shadowSundays',
				title: 'Sundays you could shadow',
				lede: 'The next open dates. Pick one in the form, or tell us another.',
				count: 4,
				emptyText:
					'The next dates are not on the rota yet. Send the form and a leader will find a Sunday that suits you.',
				button: { label: 'Any Sunday works too', href: tryHref }
			},
			{
				id: 'moments',
				type: 'moments',
				title: 'Sundays at Crestview',
				items: momentItems(),
				featured: 8,
				layout: 'gallery'
			},
			{
				id: 'team',
				type: 'voices',
				hidden: true,
				title: 'You would be in good company.',
				items: []
			},
			{
				id: 'perks',
				type: 'perks',
				title: 'What you get out of it',
				lede: 'For teenagers, and for the parents asking whether it is worth a Sunday morning.',
				items: [
					{
						title: 'Real skills on real gear',
						text: 'Sound, live camera, streaming and slides, on the same kind of kit theatres use.'
					},
					{
						title: 'Volunteer hours',
						text: 'Every Sunday you serve is volunteer time. Need your hours written down for school or an award? Ask a leader.'
					},
					{
						title: 'Something for a CV',
						text: 'Running sound or a camera for a room full of people is a real thing to put on a CV or a college form.'
					},
					{
						title: 'Steady under pressure',
						text: 'You learn to stay calm when something goes wrong, with a checklist and an adult beside you.'
					},
					{
						title: 'A team that knows your name',
						text: 'The same few people across the year, teenagers and adults side by side.'
					}
				],
				link: { label: 'Under 18? Read how it works', href: '#questions' }
			},
			{
				id: 'questions',
				type: 'steps',
				variant: 'faq',
				title: 'Questions',
				items: [
					step({
						title: 'Do I need experience?',
						text: 'No. If you can follow a service, you can learn a job. Nobody on the team knew it before they started.'
					}),
					step({
						title: 'How much time is it?',
						text: 'A few Sundays a quarter, one service each time. You pick the Sundays.'
					}),
					step({
						title: 'What if I get it wrong?',
						text: 'Everyone has, and the service carries on. You are never on your own, and every job has a checklist.'
					}),
					step({
						title: 'I am under 18. Can I join?',
						text: 'Yes. A parent or guardian says yes first, and you always work beside an adult on the team.'
					}),
					step({
						title: 'What happens after I send the form?',
						text: 'A leader gets in touch within a few days to find a Sunday that suits you. Nothing to sign.'
					})
				],
				...stepsExtras,
				note: 'Something else on your mind? Find {coordinators} after any service, or [ask in the form](#join).',
				faces: 'coordinators',
				photo: mediaRef(photos.christmasEve)
			},
			{
				id: 'roles',
				type: 'openRoles',
				variant: 'line',
				title: 'Where we need people',
				figure: 'next 8 Sundays',
				link: { label: 'How to start', href: '#join' },
				coveredText: '**There is room for you.** We would love more people on **{job}**.',
				neededText:
					'We need the most help on **{job}**. One Sunday a month makes a real difference.',
				// The line style draws no button; the card style does.
				button: { label: 'Try a Sunday', href: tryHref }
			},
			{
				id: 'join',
				type: 'tryForm',
				variant: 'closing',
				title: 'Come and try a Sunday',
				team: 'av',
				lede: 'Tell us which job sounds like you and how to reach you. A leader writes back within a few days.',
				items: facts(),
				photo: null,
				formTitle: ''
			}
		]
	};
}
