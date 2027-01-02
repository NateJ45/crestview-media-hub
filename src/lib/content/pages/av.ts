// The AV Team page (/av), as blocks, a control room since public lift step 9 (2026-12-12): the hero,
// why it matters (#why), the control room (#jobs: a signal path and the four AV jobs in a deck, whose
// live counts are the old #bench), one first-Sunday section (#sunday: the first Sunday, the dates to
// shadow as #shadow, the path that follows as #path, and #moments, which lands at its top), voices
// (#team, hidden until there are quotes), perks, questions (#questions), open roles (#roles) and the
// sign-up form (#join). The block ids and those inner ids are the page's anchors and old home
// addresses land on them (moved.ts AV_HASHES): keep them. `momentItems` stays for home's gallery.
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
				// The control room (public lift step 9, 2026-12-12): the signal path and the jobs deck. The
				// old #bench lands on the deck inside it. Counts are live (counts only).
				id: 'jobs',
				type: 'controlRoom',
				eyebrow: 'The control room',
				title: 'How a Sunday goes out',
				lede: 'Four jobs sit on the path from the platform to the room and to the people at home. Pick a station to see what the job is like.',
				stages: [
					{
						lane: 'Sound',
						label: 'Microphones and instruments',
						text: 'Voices, band and choir go in.'
					},
					{
						lane: 'Sound',
						label: 'Sound desk',
						text: 'Mixed by ear, level by level.',
						job: 'sound'
					},
					{ lane: 'Sound', label: 'The room', text: 'Speakers carry it to every seat.' },
					{
						lane: 'Words',
						label: 'Words and songs',
						text: 'Lyrics, verses and slides, ready ahead.'
					},
					{ lane: 'Words', label: 'ProPresenter', text: 'Cued one slide at a time.', job: 'pp' },
					{ lane: 'Words', label: 'The screens', text: 'The words reach every screen.' },
					{ lane: 'Picture', label: 'Cameras', text: 'Wide, close and side views.' },
					{ lane: 'Picture', label: 'Camera', text: 'Framed and switched live.', job: 'cam' },
					{
						lane: 'Picture',
						label: 'Stream',
						text: 'Picture and the desk mix go out together.',
						job: 'stream'
					},
					{
						lane: 'Picture',
						label: 'People at home',
						text: 'The service, live, wherever they are.'
					}
				],
				jobs: storyJobItems(['av']).map((j) => ({ ...j, when: '', need: '', cta: '' })),
				wantedText: 'Help wanted'
			},
			{
				// Your first Sunday, one section (public lift step 9): the old first Sunday, "Sundays you
				// could shadow" and the path. #sunday is the section, #shadow the dates, #path the strip.
				id: 'sunday',
				type: 'firstSunday',
				eyebrow: 'Your first Sunday',
				title: 'You will never be guessing.',
				lede: 'Send the form, pick a Sunday, and sit beside someone who knows the job. The team has its own app that walks you through the rest.',
				steps: [
					{
						title: 'Before',
						text: 'Send the form. A leader replies, and you pick a Sunday that suits you.',
						points: [
							'A leader writes back to you',
							'You choose the Sunday and the job to watch',
							'You get a short welcome: when to arrive and who meets you'
						]
					},
					{
						title: 'On the day',
						text: 'Sit beside the person doing the job. Watch, ask anything, and try one small thing.',
						points: [
							'Someone meets you and shows you the booth',
							'You see their checklist on their phone as they work',
							'Nobody hands you the desk on day one'
						],
						meta: '{streamTimes}. Room: {rooms}'
					},
					{
						title: 'After',
						text: 'No pressure. If you liked it, you get your own sign-in and your path.',
						points: [
							'Not for you? That is fine, nobody chases you',
							'If you want more, your path starts with short lessons',
							'Shadow again whenever it suits you'
						]
					}
				],
				datesTitle: 'Sundays you could shadow',
				count: 4,
				emptyText:
					'The next dates are not set yet. Send the form and a leader will find a Sunday that suits you.',
				button: { label: 'Any Sunday works too', href: tryHref },
				pathTitle: 'Then your path',
				path: [
					{
						title: 'Watch',
						when: 'At home, any time',
						text: 'Short lessons of a few minutes, one idea each, with a quick question to check it stuck.'
					},
					{
						title: 'Shadow',
						when: 'A few Sundays',
						text: 'A few Sundays beside someone who knows the job. A leader signs off each step; no rush.'
					},
					{
						title: 'Run it',
						when: 'When you are ready',
						text: 'Your turn, with the job, the time and a checklist on your phone, and quick help if something goes wrong.'
					}
				]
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
				art: 'booth',
				title: 'What you get out of it',
				lede: 'For teenagers, and for the parents asking whether it is worth a Sunday morning.',
				items: [
					{
						title: 'Real skills on real gear',
						text: 'Sound, live camera, streaming and slides, on the same kind of gear theaters use.'
					},
					{
						title: 'Volunteer hours',
						text: 'Every Sunday you serve is volunteer time. Need your hours written down for school or an award? Ask a leader.'
					},
					{
						title: 'Something for your résumé',
						text: 'Running sound or a camera for a room full of people is a real thing to put on a résumé or a college application.'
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
