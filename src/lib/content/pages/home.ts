// Home, as blocks: the one landing page, ten blocks in a story: the hero, why it matters
// (#why), the six jobs (#jobs), the hub's path (#path), a first Sunday (#sunday), pictures
// (#moments), voices (#team, hidden until there are quotes), questions (#questions), open
// roles (#roles) and the sign-up form (#join). The block ids are the page's anchors (the Dock
// and the old addresses land on them): jobs, sunday, roles and join must stay.
import { mediaRef } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { tryHref } from '../involved';
import { photos } from '../photos';
import { facts, step, stepsExtras, storyJobItems } from './shared';

/**
 * The moments showcase's items: all 24 photos and 10 clips as uploaded to the live library,
 * a clip as every third item for the first 30, then the last four photos. Captions stay empty on purpose:
 * the renderer falls back to the library's own alt text.
 */
function momentItems() {
	const pad = (n: number) => String(n).padStart(2, '0');
	const items: { media: string; caption: string }[] = [];
	let photo = 1;
	for (let clip = 1; clip <= 10; clip++) {
		items.push({ media: `media:moment-${pad(photo++)}`, caption: '' });
		items.push({ media: `media:moment-${pad(photo++)}`, caption: '' });
		items.push({ media: `media:moment-clip-${pad(clip)}`, caption: '' });
	}
	while (photo <= 24) items.push({ media: `media:moment-${pad(photo++)}`, caption: '' });
	return items;
}

export function homePage(): PageMeta {
	return {
		seo: {
			title: 'Crestview Media Team',
			description:
				'The Crestview Media Team runs the sound, the screens and the live stream, and its Creative team takes the photos and video. Come and try a Sunday: no experience needed.',
			image: null
		},
		blocks: [
			{
				id: 'hero',
				type: 'hero',
				variant: 'film',
				title: 'Help Sunday happen',
				lede: 'The Media Team runs the sound, the screens, the live stream and the cameras at Crestview. No experience needed: you learn it one Sunday at a time, with someone beside you.',
				photo: mediaRef(photos.hero),
				buttons: [{ label: 'Try a Sunday', href: tryHref }],
				badges: [],
				sunday: 'show',
				knockout: 'Make Sunday happen',
				// In the live library; in fixture mode they resolve to null and the stills play.
				video: 'media:hub-hero-16x9',
				videoTall: 'media:hub-hero-9x16',
				stills: [
					photos.hero,
					photos.sound,
					photos.pp,
					photos.stream,
					photos.visitor,
					photos.christmasEve
				].map((p) => ({ photo: mediaRef(p) })),
				jobs: 'show'
			},
			{
				id: 'why',
				type: 'statement',
				eyebrow: 'Why it matters',
				lines: [
					'Someone at home **hears every word** because of the sound desk.',
					'The room **sings together** because the words are on the screen.',
					'A family who could not come **still shares the service.**'
				],
				closing: 'That is the Media Team.',
				photos: [photos.sound, photos.pp, photos.stream].map((p) => ({ photo: mediaRef(p) }))
			},
			{
				id: 'jobs',
				type: 'jobCards',
				variant: 'carousel',
				title: 'Six jobs. Pick the one that sounds like you.',
				lede: 'Every job starts the same way: beside someone who already does it.',
				link: { label: 'Meet the Creative team', href: '/creative' },
				timeNote: '',
				// The story cards draw name, text, why, learn, time and picture only; the fan and tab
				// fields stay empty so the stored page stays small.
				jobs: storyJobItems().map((j) => ({ ...j, when: '', need: '', cta: '' }))
			},
			{
				id: 'bench',
				type: 'bench',
				title: 'Who does each job',
				lede: 'How many people can do each Sunday job, counted from our rota. Where it says **help wanted**, one more person makes a real difference. Everyone starts by shadowing.',
				wantedText: 'Help wanted',
				roomText: 'Room for more',
				button: { label: 'Not sure which? Try any Sunday', href: tryHref }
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
						text: 'A short lesson at home, whenever suits you.',
						points: [
							'Lessons of a few minutes, one idea each',
							'A quick question to check it stuck',
							'Practice on a drawn copy of the desk'
						]
					},
					{
						title: 'Shadow',
						text: 'A few Sundays beside someone who knows the job.',
						points: [
							'Your path shows what comes next',
							'A coordinator signs off each Sunday step',
							'No rush: shadow until you feel ready'
						]
					},
					{
						title: 'Run it',
						text: 'Your turn, with the checklist beside you.',
						points: [
							'Your job, your time and who is beside you',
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
					{ screen: 'badges', caption: 'Badges for what you have learned. Nobody is ranked.' },
					{
						screen: 'thisSunday',
						caption: 'On the day: your job, your time and your checklist.'
					}
				],
				tourTitle: 'Inside the app',
				tour: [
					{
						screen: 'sundays',
						title: 'Your Sundays',
						text: "Every Sunday you are on, in one list. Tap I'll be there so the coordinators know."
					},
					{
						screen: 'cover',
						title: "Can't make it?",
						text: 'Say so in the app. It shows who could cover, and a coordinator asks them for you.'
					},
					{
						screen: 'live',
						title: 'Live Sunday',
						text: 'During the service the order runs on every phone in the booth, so you always know what comes next.'
					},
					{
						screen: 'help',
						title: "Something's wrong",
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
						text: 'Send the form. A coordinator replies, and you pick a Sunday that suits you.',
						points: [
							'A coordinator writes back to you',
							'You choose the Sunday and the job to watch',
							'You get a short welcome: when to arrive and who meets you'
						],
						screen: 'welcome',
						photo: mediaRef(photos.visitor)
					}),
					step({
						title: 'On the day',
						text: 'Sit beside the person doing the job. Watch, ask anything, and try one small thing.',
						points: [
							'Someone meets you and shows you the booth',
							'You see their checklist on their phone as they work',
							'Nobody hands you the desk on day one'
						],
						screen: 'thisSunday',
						time: '{streamTimes}',
						photo: mediaRef(photos.hero)
					}),
					step({
						title: 'After',
						text: 'No pressure. If you liked it, you get your own sign-in and your path.',
						points: [
							'Not for you? That is fine, nobody chases you',
							'If you want more, your path starts with short lessons',
							'Shadow again whenever it suits you'
						],
						screen: 'path',
						photo: mediaRef(photos.christmasEve)
					})
				],
				...stepsExtras
			},
			{
				id: 'shadow',
				type: 'shadowSundays',
				title: 'Sundays you could shadow',
				lede: 'Pick a date and sit beside someone for one service. You watch, ask anything and see if you like it.',
				count: 4,
				emptyText:
					'The next dates are not on the rota yet. Send the form and a coordinator will find a Sunday that suits you.',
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
						text: 'Every Sunday you serve is volunteer time. Need your hours written down for school or an award? Ask a coordinator.'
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
						text: 'No. Everyone on the team started by sitting beside someone. If you can follow a service, you can learn a job.'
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
						text: 'A coordinator gets in touch within a few days to find a Sunday that suits you. Nothing to sign.'
					})
				],
				...stepsExtras,
				note: 'Something else on your mind? Find {coordinators} after any service, or [ask in the form](#join).',
				photo: mediaRef(photos.christmasEve)
			},
			{
				id: 'roles',
				type: 'openRoles',
				variant: 'line',
				title: 'Where we need people',
				figure: 'next 8 Sundays',
				link: { label: 'How to start', href: '#join' },
				coveredText:
					'**There is room for you.** We would love more people on **{job}**. Every newcomer starts by shadowing: watch one Sunday, do a little the next, then take a turn.',
				neededText:
					'We need the most help on **{job}**. One Sunday a month makes a real difference, and you would never be on your own.',
				button: { label: 'Try a Sunday', href: tryHref }
			},
			{
				id: 'join',
				type: 'tryForm',
				variant: 'closing',
				title: 'Come and try a Sunday',
				lede: 'Nothing to sign, and no pressure to come back. {coordinators} will sit you beside someone who knows the job, and you see if you like it.',
				items: facts(),
				photo: null,
				formTitle: ''
			}
		]
	};
}
