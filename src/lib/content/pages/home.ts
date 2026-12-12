// The public front door (/), as blocks (Nathan, 2026-12-09): "Crestview Media & Worship", three
// teams as equals. The hero film, the three teams (#teams), the numbers (#numbers), what
// volunteers say (#voices, off the page until leaders enter quotes), why it matters (#heart), a year of
// pictures (#pictures), a first Sunday on any team (#first), questions (#questions) and the one
// form that asks which team first (#join). The AV story that was home lives at /av (av.ts); its
// old addresses (/#jobs, /#sunday...) are forwarded there, so no block here may take one of the
// ids in moved.ts AV_HASHES.
import { mediaRef } from '#lib/blocks/photos.js';
import type { PageMeta } from '#lib/blocks/types.js';
import { BAND_JOBS, BAND_JOB_WORDS } from '../../band-jobs';
import { tryHref } from '../involved';
import { photos } from '../photos';
import { momentItems } from './av';
import { facts, step, stepsExtras } from './shared';

export function homePage(): PageMeta {
	return {
		seo: {
			title: 'Crestview Media & Worship',
			description:
				'Three teams make Sunday happen at Crestview: the AV Team, the Creative team and Worship. Come and try a Sunday: no experience needed.',
			image: null
		},
		blocks: [
			{
				id: 'hero',
				type: 'hero',
				variant: 'film',
				title: 'Three teams. One Sunday.',
				lede: 'Sound and screens, photos and video, voices and instruments. Pick the team that sounds like you: no experience needed, and someone is always beside you.',
				photo: mediaRef(photos.hero),
				buttons: [
					{ label: 'Try a Sunday', href: tryHref },
					{ label: 'Meet the teams', href: '#teams' }
				],
				badges: [],
				sunday: 'show',
				knockout: 'Make Sunday happen',
				video: 'media:hub-hero-16x9-v2',
				videoTall: 'media:hub-hero-9x16-v2',
				chapters: 'teams',
				chapterAv: 'media:hub-hero-16x9-v2',
				chapterCreative: 'media:creative-hero-16x9-v2',
				chapterWorship: 'media:life-clip-choir-row',
				stills: [
					mediaRef(photos.hero),
					'media:creative-lowlight-band',
					mediaRef(photos.sound),
					'media:life-vbs-19',
					'media:creative-worship-from-back',
					mediaRef(photos.stream)
				].map((photo) => ({ photo })),
				jobs: 'hide'
			},
			{
				id: 'teams',
				type: 'teams',
				eyebrow: 'Three teams',
				title: 'Find your place on Sunday',
				lede: 'Each team has its own leaders, its own rhythm and room for you. Point at one to see what it does.',
				items: [
					{
						team: 'av',
						title: 'AV Team',
						text: 'The sound, the words on the screens, the live stream and the cameras. You keep the room and the people watching at home together.',
						points: ['Sound', 'Slides', 'Live stream', 'Camera'],
						time: 'A few Sundays a quarter, one service each time',
						photo: mediaRef(photos.pp),
						clip: 'media:hub-hero-9x16-v2',
						link: { label: 'Meet the AV Team', href: '/av' }
					},
					{
						team: 'creative',
						title: 'Creative team',
						text: 'Photos and short films of church life: services, events and the moments in between, for social media, the website and print.',
						points: ['Photography', 'Video'],
						time: 'The shoots you pick, when they suit you',
						photo: 'media:life-vbs-19',
						clip: 'media:creative-hero-9x16-v2',
						link: { label: 'Meet the Creative team', href: '/creative' }
					},
					{
						team: 'worship',
						title: 'Worship',
						text: 'Sing or play in the band, or join the choir, and help the whole church sing together.',
						points: BAND_JOBS.filter((j) => j !== 'band').map((j) => BAND_JOB_WORDS[j]),
						time: 'Rehearsals and the Sundays you pick',
						photo: 'media:creative-lowlight-band',
						clip: 'media:life-clip-choir-row',
						link: { label: 'Meet the worship team', href: '/worship' }
					}
				]
			},
			{
				id: 'numbers',
				type: 'figures',
				eyebrow: 'Room for you',
				title: 'A team that keeps growing',
				items: [
					{ figure: 'trained', label: 'Trainings complete on the AV jobs' },
					{ figure: 'learning', label: 'Trainings under way right now' },
					{ figure: 'jobs', label: 'Jobs you could try across the teams' }
				],
				note: 'Counted from the rota, never a name. There is room for one more.'
			},
			// Off the page until a leader enters real quotes in the page editor: never write one here.
			{
				id: 'voices',
				type: 'voices',
				title: 'In their own words',
				items: []
			},
			{
				id: 'heart',
				type: 'statement',
				eyebrow: 'Why it matters',
				lines: [
					'Someone at the back **catches every word** because of the sound desk.',
					'The room **sings together** because of the band, the choir and the words on the screen.',
					'The week **lives on in pictures** for everyone who could not be there.'
				],
				closing: 'That is Media & Worship.',
				photos: [mediaRef(photos.sound), 'media:creative-lowlight-singer', 'media:life-vbs-23'].map(
					(photo) => ({ photo })
				)
			},
			{
				id: 'pictures',
				type: 'moments',
				title: 'A year at Crestview',
				items: momentItems(),
				featured: 8,
				layout: 'gallery',
				index: 'show'
			},
			{
				id: 'first',
				type: 'steps',
				variant: 'stack',
				title: 'Your first Sunday',
				items: [
					step({
						title: 'Before',
						text: 'Send the form. A leader from your team writes back, and you pick a Sunday that suits you.',
						points: [
							'A leader from the team you picked writes back',
							'You choose the Sunday, and what you would like to see',
							'You get a short welcome: when to arrive and who meets you'
						],
						screen: 'welcome',
						photo: 'media:life-easter-05'
					}),
					step({
						title: 'On the day',
						text: 'Come along beside someone who knows it: in the booth, behind a camera or with the band. Watch, ask anything, and try one small thing.',
						points: [
							'Someone meets you and shows you round',
							'Nobody hands you the desk, the camera or a solo on day one',
							'Ask anything, as often as you like'
						],
						time: '{streamTimes}',
						photo: 'media:creative-worship-side-profile'
					}),
					step({
						title: 'After',
						text: 'No pressure. If you liked it, a leader shows you the next step and you pick your Sundays.',
						points: [
							'Not for you? That is fine, nobody chases you',
							'Want more? Your team shows you how to start',
							'Try another team whenever you like'
						],
						photo: 'media:life-easter-07'
					})
				],
				...stepsExtras
			},
			{
				id: 'questions',
				type: 'steps',
				variant: 'faq',
				title: 'Questions',
				items: [
					step({
						title: 'Do I need experience?',
						text: 'No. Every team teaches you one Sunday at a time, with someone beside you. Musicians: tell us what you play and we will find the right fit.'
					}),
					step({
						title: 'Can I join more than one team?',
						text: 'Yes. Tick everything that interests you in the form, and each team writes back.'
					}),
					step({
						title: 'How much time is it?',
						text: 'You pick your Sundays. Most people serve a few times a quarter; the band and choir also rehearse.'
					}),
					step({
						title: 'I am under 18. Can I join?',
						text: 'Yes. A parent or guardian says yes first, and you always serve beside an adult.'
					}),
					step({
						title: 'What happens after I send the form?',
						text: 'A leader from the team you picked gets in touch within a few days. Nothing to sign.'
					})
				],
				...stepsExtras,
				note: 'Something else on your mind? Find {coordinators} (AV), {creativeLeads} (Creative) or {worshipLeads} (Worship) after any service, or [ask in the form](#join).',
				photo: mediaRef(photos.christmasEve)
			},
			{
				id: 'join',
				type: 'tryForm',
				variant: 'closing',
				team: 'all',
				title: 'Come and try a Sunday',
				lede: 'Pick a team, tick what sounds like you and say how to reach you. A leader from that team writes back within a few days.',
				items: facts(),
				photo: null,
				formTitle: ''
			}
		]
	};
}
