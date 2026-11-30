// Home, as blocks: the one landing page. Six blocks, one job each: the hero, the jobs
// (#jobs), a Sunday (#sunday), pictures, open roles (#roles) and the sign-up form (#join).
// The block ids are the page's anchors (the Dock and the old addresses land on them).
import { mediaRef } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { coordinatorList, tryHref } from '../involved';
import { photos } from '../photos';
import { facts, jobItems, step, stepsExtras } from './shared';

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
				buttons: [
					{ label: 'Try a Sunday', href: tryHref },
					{ label: 'See the jobs', href: '#jobs' }
				],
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
				id: 'jobs',
				type: 'jobCards',
				variant: 'fan',
				title: 'Four jobs on a Sunday, two behind a camera',
				lede: 'The AV team runs the sound, the screens, the stream and the cameras. Open a card to see what it involves and the time it asks. The Creative team takes the photos and video.',
				link: { label: 'Meet the Creative team', href: '/creative' },
				timeNote: '',
				jobs: jobItems(),
				panels: [
					{ big: '4', text: 'AV jobs' },
					{ big: '0', text: 'experience needed' },
					{ big: '1', text: 'Sunday at a time' }
				]
			},
			{
				id: 'sunday',
				type: 'steps',
				variant: 'facts',
				title: 'What a Sunday is like',
				items: [
					step({
						title: 'Before you arrive',
						text: 'Slides are built during the week. On Friday everyone serving gets an email with their job, the time and their checklist.'
					}),
					step({
						title: 'Setting up',
						text: 'Desks go on, mics are checked, the slides are clicked through once and the camera finds its shots.'
					}),
					step({
						title: 'During and after',
						text: 'You do your one job with the checklist beside you while the service goes out live. Then everything is switched off.'
					})
				],
				...stepsExtras
			},
			{
				id: 'moments',
				type: 'moments',
				title: 'Sundays at Crestview',
				items: momentItems(),
				featured: 8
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
				lede: `Nothing to sign, and no pressure to come back. ${coordinatorList()} will sit you beside someone who knows the job, and you see if you like it.`,
				items: facts(),
				photo: null,
				formTitle: ''
			}
		]
	};
}
