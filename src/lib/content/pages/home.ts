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
				id: 'path',
				type: 'hubPreview',
				variant: 'cards',
				title: 'You will never be guessing.',
				lede: 'There is a path for every job, and the team has its own app that walks you through it.',
				steps: [
					{ title: 'Watch', text: 'A short lesson at home, whenever suits you.' },
					{ title: 'Shadow', text: 'A few Sundays beside someone who knows the job.' },
					{ title: 'Run it', text: 'Your turn, with the checklist beside you.' }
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
				note: "What you see here is the team's own hub, shown with made-up names.",
				// Behind the three cards (cards style): the words on screen, the sound desk's worship, the stream.
				photos: [photos.pp, photos.sound, photos.stream].map((p) => ({ photo: mediaRef(p) }))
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
						photo: mediaRef(photos.visitor)
					}),
					step({
						title: 'On the day',
						text: 'Sit beside the person doing the job. Watch, ask anything, and try one small thing.',
						time: '{streamTimes}',
						photo: mediaRef(photos.hero)
					}),
					step({
						title: 'After',
						text: 'No pressure. If you liked it, you get your own sign-in and your path.',
						photo: mediaRef(photos.christmasEve)
					})
				],
				...stepsExtras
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
				note: 'Something else on your mind? Find {coordinators} after any service, or [ask in the form](#join).'
			},
			{
				id: 'roles',
				type: 'openRoles',
				variant: 'line',
				title: 'Where we need people',
				figure: 'next 8 Sundays',
				link: { label: 'How to start', href: '#join' },
				coveredText:
					'**There is room for you.** Every job has someone for the next 8 Sundays, so you would start by shadowing: watch one Sunday, do a little the next, then take a turn. More hands means fewer Sundays each.',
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
