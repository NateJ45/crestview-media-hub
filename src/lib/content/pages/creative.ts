// The Creative team page (/creative), as blocks. The pictures are `media:<id>` refs into the
// media library (scripts/creative-media-import.mjs puts them there); until the library has a
// ready picture its slot draws the panel, never a broken image. Captions never name anyone.
import type { GalleryItem, PageMeta } from '#lib/blocks/types.js';
import { tryHref } from '../involved';
import { jobItems, step, stepsExtras } from './shared';

const pic = (id: string, caption: string, size: GalleryItem['size'] = 'normal'): GalleryItem => ({
	photo: `media:${id}`,
	caption,
	size
});

export const creativeGallery: GalleryItem[] = [
	pic('life-vbs-15', 'Events are loud. Your pictures can be too.'),
	pic('life-ash-04', 'Look for the small thing.'),
	pic('life-maundy-02', 'From the side, you stay out of the way.'),
	pic('life-ash-02', 'Dim rooms are fine once you know the trick.'),
	pic('life-shoebox-03', 'Hands tell a story without a face.'),
	pic('life-sunday-03', 'From the back, the whole room fits in one frame.'),
	pic('life-souper-05', 'Details tell the fellowship story.'),
	pic('life-vbs-27', 'A fast shutter holds the moment.'),
	pic('life-vbs-34', 'Wide shots show the day. Close ones show the people.')
];

/**
 * "A year of things to shoot": the strip under the jobs, 24 photos and clips (STRIP_MAX, all it shows)
 * from across the year, the first Creative set (`creative-*`) mixed with the 2026-12-03 one
 * (`life-*`). A clip is every third item. Captions stay empty: the library's alt text is read.
 */
const YEAR_PHOTOS = [
	'creative-action-kickball-catch',
	'life-fair-01',
	'life-souper-02',
	'creative-detail-candle-hand',
	'life-vbs-08',
	'life-maundy-01',
	'creative-action-vbs-hoop',
	'life-shoebox-01',
	'life-ash-07',
	'creative-hero-easter-sanctuary',
	'life-fair-04',
	'life-vbs-18',
	'creative-detail-coffee-table',
	'life-easter-07',
	'life-vbs-22',
	'life-sunday-02'
];
const YEAR_CLIPS = [
	'life-clip-helper-laugh',
	'creative-clip-stained-glass',
	'life-clip-craft-marker',
	'life-clip-church-sign',
	'life-clip-water-cooler',
	'life-clip-winter-hats',
	'life-clip-tree-lights',
	'life-clip-organ'
];
export function yearItems() {
	const items: { media: string; caption: string }[] = [];
	YEAR_PHOTOS.forEach((id, i) => {
		items.push({ media: `media:${id}`, caption: '' });
		if (i % 2 === 1 && YEAR_CLIPS[(i - 1) / 2])
			items.push({ media: `media:${YEAR_CLIPS[(i - 1) / 2]}`, caption: '' });
	});
	return items;
}

export function creativePage(): PageMeta {
	return {
		seo: {
			title: 'Creative team',
			description:
				'Take the photos and film the short clips that show Crestview to people who could not be there. No camera needed: your phone is fine.',
			image: null
		},
		blocks: [
			{
				id: 'top',
				type: 'hero',
				variant: 'film',
				title: 'Help people see what happens at Crestview',
				lede: 'The Creative team takes the photos and films the short clips that show our church to the people who could not be there, and to the people who have not come yet. No camera needed, no experience needed, and your phone is fine. Anyone from 14 up.',
				photo: 'media:creative-hero-kickball',
				// A fast cut of the year, VBS first (2026-12-03), in the live library only: a recut always
				// gets new ids, because media files are cached for a year. In fixture mode they resolve
				// to null and the still is the hero; it is also the poster and the reduced-motion view.
				video: 'media:creative-hero-16x9-v2',
				videoTall: 'media:creative-hero-9x16-v2',
				buttons: [
					{ label: 'Try a Sunday', href: tryHref },
					{ label: 'See the two jobs', href: '#jobs' }
				],
				badges: [],
				sunday: 'hide'
			},
			{
				id: 'gallery',
				type: 'gallery',
				title: 'What it looks like',
				lede: 'A few frames from our own Sundays and events.',
				items: creativeGallery
			},
			{
				id: 'jobs',
				type: 'jobCards',
				variant: 'cards',
				title: 'Two jobs, and you can start either',
				lede: 'Photo catches the moments. Video gathers short clips the team cuts into a recap or a Reel.',
				link: { label: 'The AV jobs', href: '/av#jobs' },
				timeNote: '',
				jobs: jobItems(['creative'])
			},
			{
				id: 'year',
				type: 'moments',
				title: 'A year of things to shoot',
				items: yearItems(),
				featured: 8,
				layout: 'strip'
			},
			{
				id: 'how',
				type: 'steps',
				variant: 'process',
				title: 'From your first Sunday to the screens',
				items: [
					step({
						title: 'Say hello',
						text: 'Try a Sunday. Tell us if you prefer photo or video, and what you shoot with.'
					}),
					step({
						title: 'Shoot beside someone',
						text: 'Your first time, a leader or an experienced volunteer is next to you. They show you where to stand and what to look for.'
					}),
					step({
						title: 'Hand in your best 20',
						text: 'Put them in the shared album. A leader picks what gets posted, so you never post anything yourself.'
					}),
					step({
						title: 'On the screens before the service',
						text: 'Pictures from past Sundays play on the sanctuary screens while people arrive, so the room sees its own church.'
					}),
					step({
						title: 'Out to everyone else',
						text: 'The best few go on the church social pages, and clips get cut into a short recap or a Reel for anyone who missed the day.'
					})
				],
				...stepsExtras,
				note: 'Five steps from your first shoot to the screens.'
			},
			{
				id: 'faq',
				type: 'steps',
				variant: 'faq',
				title: 'Questions',
				items: [
					step({
						title: 'Who is it for?',
						text: 'People who notice things, like the small moment, the good light, the funny face. If you have never done this before, that is fine: we teach the church part, like where to stand, what to leave alone and how to shoot in a dim room.'
					}),
					step({
						title: 'Can I join if I am under 18?',
						text: 'You are welcome. A parent signs off first, and an adult shoots beside you.'
					}),
					step({
						title: 'Do I need a good camera?',
						text: 'No. A recent phone does most of it. If you have an entry-level camera, bring it. We will show you how to get the best from either.'
					}),
					step({
						title: 'Will I get in the way of worship?',
						text: "Not if you follow the team's rules. You stay at the back or side, use a silent shutter, never use flash and stay still during prayer and communion. We practise this together first."
					}),
					step({
						title: 'What about photos of children?',
						text: 'Children are photographed only with a parent’s consent. We never put a child’s full name next to a picture, and we keep a do-not-photograph list for events like VBS.'
					}),
					step({
						title: 'How much time is it?',
						text: 'About an hour on a Sunday plus a short upload afterwards. Events are longer, and you pick the ones you can do. The aim is a rotation of roughly one week in three, so nobody is always on.'
					}),
					step({
						title: 'Who sees my pictures?',
						text: 'The whole church: the sanctuary screens before services, the social pages, the website and sometimes print.'
					})
				],
				...stepsExtras,
				note: 'Something else on your mind? Find {creativeLeads} after any service, or [ask in the form](#join).',
				faces: 'creativeLeads'
			},
			{
				id: 'join',
				type: 'tryForm',
				variant: 'closing',
				team: 'creative',
				title: 'Come and try a Sunday',
				lede: 'Nobody starts knowing how. Tell us photo or video, and a leader writes back to find a Sunday or an event that suits you.',
				items: [
					{
						title: 'What it is',
						text: 'Photos and short clips of Sundays and events, with friendly people beside you.'
					},
					{
						title: 'Time it asks',
						text: 'About an hour on a Sunday plus a short upload. Events are longer, and you pick.'
					},
					{
						title: 'How to start',
						text: 'Try one Sunday shadowing someone. Nothing to sign, and no pressure to come back.'
					}
				],
				photo: null,
				formTitle: ''
			}
		]
	};
}
