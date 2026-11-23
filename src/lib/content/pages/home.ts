// Home, as blocks: today's page built from the content modules (hub.ts, jobs.ts, involved.ts).
import { mediaRef } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { news, verse } from '../hub';
import { coordinators, tryHref } from '../involved';
import { photos } from '../photos';
import { facts, jobItems } from './shared';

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
	const team = `${coordinators.slice(0, -1).join(', ')} and ${coordinators.at(-1)}`;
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
				variant: 'reel',
				title: 'Help every Sunday reach everyone',
				lede: 'The Media Team runs the sound, the screens, the live stream and the cameras at Crestview. No experience needed: you learn it one Sunday at a time, with someone beside you.',
				photo: mediaRef(photos.hero),
				buttons: [
					{ label: 'Try a Sunday', href: tryHref },
					{ label: 'See the jobs', href: '/jobs' }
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
				id: 'manifesto',
				type: 'manifesto',
				photo: mediaRef(photos.christmasEve),
				lines: [
					'Every Sunday, someone watches from a hospital bed.',
					'Someone else hears the words to a song they have never sung.',
					'None of that happens by itself. A handful of people make it happen, most of them learning as they go.',
					'You could be one of them.'
				]
			},
			{
				id: 'jobs',
				type: 'jobCards',
				variant: 'fan',
				title: 'Four AV jobs, and you can start any of them',
				lede: 'Each one keeps a part of Sunday going. Pick the one that sounds like you.',
				link: { label: 'All about the jobs', href: '/jobs' },
				timeNote: '',
				jobs: jobItems(),
				panels: [
					{ big: '4', text: 'AV jobs' },
					{ big: '0', text: 'experience needed' },
					{ big: '1', text: 'Sunday at a time' }
				]
			},
			{
				id: 'creative',
				type: 'photo',
				variant: 'story',
				photo: 'media:creative-action-kickball-run',
				title: 'Photographers and film makers wanted',
				text: 'The new Creative team shoots Sundays and events for our socials and website. No camera needed. Your phone is fine.',
				rows: [
					{
						title: 'See the Creative team',
						meta: 'Photo and video, Sundays and events',
						href: '/creative'
					}
				],
				span: 's-12 m-12'
			},
			{ id: 'onair', type: 'thisSunday', variant: 'onAir' },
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
				title: 'Where we need people',
				figure: 'next 8 Sundays',
				link: { label: 'How to start', href: '/get-involved' },
				coveredText:
					'**Every job is covered for the next 8 Sundays.** New people are still welcome: more hands means fewer Sundays each.',
				neededText:
					'We need the most help on **{job}**. One Sunday a month makes a real difference, and you would never be on your own.',
				button: { label: 'Try a Sunday', href: tryHref },
				span: 's-5 m-12'
			},
			{
				id: 'news',
				type: 'news',
				title: 'What the team is up to',
				items: news.map((n) => ({
					when: n.when,
					tone: n.tone,
					text: n.text,
					link: n.link ? { label: n.link.label, href: n.link.href } : null
				})),
				span: 's-4 m-6'
			},
			{
				id: 'verse',
				type: 'verse',
				title: 'Verse of the day',
				text: verse.text,
				reference: verse.reference,
				span: 's-3 m-6'
			},
			{
				id: 'story',
				type: 'photo',
				variant: 'story',
				photo: mediaRef(photos.visitor),
				title: `${team} will show you the ropes`,
				text: 'They look after the rota and help everyone who joins. Your first Sunday, one of them, or someone they trust, sits right beside you. Ask anything, before, during or after the service.',
				rows: [
					{
						title: 'How a Sunday comes together',
						meta: "From Tuesday's slides to the live stream",
						href: '/sunday'
					}
				],
				span: 's-7 m-12'
			},
			{
				id: 'starters',
				type: 'guides',
				variant: 'starters',
				title: 'Learn it at home first',
				lede: '',
				figure: 'free',
				link: { label: 'All the guides', href: '/learn' },
				span: 's-5 m-12'
			},
			{
				id: 'join',
				type: 'tryForm',
				variant: 'home',
				title: 'Come and try a Sunday',
				lede: 'Nobody starts knowing how. You sit beside someone who does, and see if you like it.',
				items: facts(),
				photo: null,
				formTitle: ''
			}
		]
	};
}
