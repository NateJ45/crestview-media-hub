// The Creative team page (/creative), as blocks. The pictures are `media:<id>` refs into the
// media library (scripts/creative-media-import.mjs puts them there); until the library has a
// ready picture its slot draws the panel, never a broken image. Captions never name anyone.
import type { GalleryItem, PageMeta } from '#lib/blocks/types.js';
import { tryHref } from '../involved';
import { cta, jobItems, step, stepsExtras } from './shared';

const pic = (id: string, caption: string, size: GalleryItem['size'] = 'normal'): GalleryItem => ({
	photo: `media:${id}`,
	caption,
	size
});

export const creativeGallery: GalleryItem[] = [
	pic('creative-action-vbs-hoop', 'Events are loud. Your pictures can be too.'),
	pic('creative-detail-candle-hand', 'Look for the small thing.'),
	pic('creative-worship-side-profile', 'From the side, you stay out of the way.'),
	pic('creative-lowlight-band', 'Dim rooms are fine once you know the trick.'),
	pic('creative-detail-bible-hands', 'Hands tell a story without a face.'),
	pic('creative-hero-easter-sanctuary', 'From the back, the whole room fits in one frame.'),
	pic('creative-detail-coffee-table', 'Details tell the fellowship story.'),
	pic('creative-action-kickball-catch', 'A fast shutter holds the catch.'),
	pic('creative-wide-vbs-sanctuary', 'Wide shots show the day. Close ones show the people.')
];

export function creativePage(): PageMeta {
	return {
		seo: {
			title: 'Creative team',
			description:
				'Take the photos and film the short clips that show Crestview to people who could not be there. No camera needed: your phone is fine.',
			image: 'media:creative-hero-kickball'
		},
		blocks: [
			{
				id: 'top',
				type: 'hero',
				variant: 'photo',
				title: 'Help people see what happens at Crestview',
				lede: 'The Creative team takes the photos and films the short clips that show our church to the people who could not be there, and to the people who have not come yet. No camera needed, no experience needed, and your phone is fine. Anyone from 14 up.',
				photo: 'media:creative-hero-kickball',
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
				link: { label: 'The AV jobs', href: '/#jobs' },
				timeNote: '',
				jobs: jobItems(['creative'])
			},
			{
				id: 'how',
				type: 'steps',
				variant: 'facts',
				title: 'How it works',
				items: [
					step({
						title: 'Say hello',
						text: 'Try a Sunday. Tell us if you prefer photo or video, and what you shoot with.'
					}),
					step({
						title: 'Shoot beside someone',
						text: 'Your first time, a coordinator or an experienced volunteer is next to you. They show you where to stand and what to look for.'
					}),
					step({
						title: 'Hand it in',
						text: 'You pick your best 20 and put them in the shared album. A coordinator approves what gets posted. You do not post anything yourself.'
					})
				],
				...stepsExtras
			},
			{
				id: 'where',
				type: 'steps',
				variant: 'facts',
				title: 'Where your work ends up',
				items: [
					step({
						title: 'Our social pages',
						text: 'The best few pictures from a Sunday go on the church social pages. A coordinator picks them and posts them, never you.'
					}),
					step({
						title: 'The screens before the service',
						text: 'Pictures from past Sundays play on the sanctuary screens while people arrive, so the room sees its own church.'
					}),
					step({
						title: 'Sunday recaps',
						text: 'Clips get cut into a short recap or a Reel, so anyone who missed a Sunday can see what happened.'
					})
				],
				...stepsExtras
			},
			{
				id: 'faq',
				type: 'steps',
				variant: 'faq',
				title: 'Questions',
				items: [
					step({
						title: 'What would I do?',
						text: 'You would be one of the people with a camera at a Sunday service or a church event. Your pictures and clips end up on our socials, the website and sometimes in print. Most Sundays you shoot for about an hour. Event days are longer, and you pick the ones you can do.'
					}),
					step({
						title: 'Who is it for?',
						text: 'You do not need a camera: your phone is fine, and so is an entry-level camera if you already own one. You notice things, like the small moment, the good light, the funny face. And if you have never done this before, that is fine: we teach the church part, like where to stand, what to leave alone and how to shoot in a dim room.'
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
						text: 'About an hour on a Sunday plus a short upload afterwards. Events are longer. The aim is a rotation of roughly one week in three, so nobody is always on.'
					}),
					step({
						title: 'Who sees my pictures?',
						text: 'A coordinator reviews your top 20. Approved ones go on social media, the website or print. Nothing is posted until someone approves it.'
					})
				],
				...stepsExtras
			},
			cta({
				title: 'Come and try a Sunday',
				lede: 'Nobody starts knowing how. Bring your phone and see if you like it.',
				facts: [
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
				ask: 'Questions first? Find {coordinators} after any service.'
			})
		]
	};
}
