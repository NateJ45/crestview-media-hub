// The Creative team page (/creative), as blocks. The pictures are `media:<id>` refs into the
// media library (scripts/creative-media-import.mjs puts them there); until the library has a
// ready picture its slot draws the panel, never a broken image. Captions never name anyone.
import type { FrameItem, GalleryItem, PageMeta, WorkItem } from '#lib/blocks/types.js';
import { tryHref } from '../involved';
import { jobDetails, jobLearn, jobTime } from '../jobs';
import { step, stepsExtras } from './shared';

const pic = (id: string, caption: string, size: GalleryItem['size'] = 'normal'): GalleryItem => ({
	photo: `media:${id}`,
	caption,
	size
});

/** The old sliding gallery's pictures. The page no longer draws that gallery (step 10 replaced it with the portfolio grid); the list stays for its test. */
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
 * "Selected work" (public lift step 10): the team's photographs for the portfolio grid, fourteen
 * from across the year so it reads as a year and not one weekend (the `life-*` set mixed with the
 * first Creative set). A caption says what it is; `when` is the event and season. Never who.
 * A picture that is not public ready is simply left out, so the grid never shows a hole.
 */
const work = (id: string, caption: string, when: string): WorkItem => ({
	photo: `media:${id}`,
	caption,
	when
});
export const selectedWork: WorkItem[] = [
	work('creative-hero-easter-sanctuary', 'The sanctuary before the service', 'Easter, spring'),
	work('life-vbs-15', 'Games on the lawn', 'Vacation Bible School, summer'),
	work('life-ash-04', 'A small detail', 'Ash Wednesday, late winter'),
	work('life-souper-05', 'Around the table', 'Souper Bowl, winter'),
	work('life-maundy-02', 'Seen from the side', 'Maundy Thursday, spring'),
	work('creative-action-kickball-catch', 'A catch, mid-air', 'Kickball, outdoors'),
	work('life-shoebox-03', 'Hands at work', 'Shoebox packing, autumn'),
	work('life-sunday-03', 'The whole room from the back', 'A Sunday service'),
	work('creative-detail-candle-hand', 'Candlelight', 'An evening service'),
	work('life-vbs-27', 'A fast shutter', 'Vacation Bible School, summer'),
	work('life-ash-02', 'A dim room', 'Ash Wednesday, late winter'),
	work('life-fair-01', 'Booths and tables', 'The church fair'),
	work('creative-detail-coffee-table', 'Before the service starts', 'A Sunday morning'),
	work('life-vbs-34', 'The day in one wide frame', 'Vacation Bible School, summer')
];

/** The contact sheet's clips: the library's short clips, each captioned plainly (what, never who). */
const frame = (id: string, caption: string): FrameItem => ({ media: `media:${id}`, caption });
export const contactSheet: FrameItem[] = [
	frame('creative-clip-stained-glass', 'Light through the stained glass'),
	frame('life-clip-helper-laugh', 'A helper laughing'),
	frame('life-clip-craft-marker', 'Colouring at the craft table'),
	frame('life-clip-church-sign', 'The church sign'),
	frame('life-clip-water-cooler', 'The water cooler'),
	frame('life-clip-winter-hats', 'Winter hats on the rack'),
	frame('life-clip-tree-lights', 'Tree lights'),
	frame('life-clip-organ', 'The organ')
];

const doColumn = (key: 'photo' | 'video', heading: string, cta?: string) => {
	const j = jobDetails.find((d) => d.key === key)!;
	return {
		job: key,
		heading,
		text: j.text,
		facts: [
			{ label: 'A shoot', text: j.when },
			{ label: 'The kit', text: j.need },
			{ label: 'What you learn', text: jobLearn[key] },
			{ label: 'Time it asks', text: jobTime[key] }
		],
		cta: cta ?? j.cta
	};
};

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
				variant: 'plate',
				title: 'Help people see what happens at Crestview',
				lede: 'The Creative team takes the photos and films the short clips that show our church to the people who could not be there, and to the people who have not come yet. No camera needed, no experience needed, and your phone is fine. Anyone from 14 up.',
				photo: 'media:creative-hero-kickball',
				buttons: [
					{ label: 'Try a Sunday', href: tryHref },
					{ label: 'See the work', href: '#gallery' }
				],
				badges: [],
				sunday: 'hide',
				marks: [
					{ job: 'photo', text: 'Catch the moments', href: '#jobs' },
					{ job: 'video', text: 'Gather the short clips', href: '#jobs' }
				]
			},
			{
				id: 'gallery',
				type: 'portfolio',
				eyebrow: 'Selected work',
				title: 'Pictures from our own year',
				lede: 'Taken by people on the team, most of them new to it when they started. Choose any picture to see it larger.',
				items: selectedWork
			},
			{
				id: 'year',
				type: 'filmStrip',
				eyebrow: 'Contact sheet',
				title: 'And a few seconds of film',
				lede: 'Short clips from Sundays and events. One plays at a time, without sound, and you can pause it.',
				items: contactSheet
			},
			{
				id: 'jobs',
				type: 'jobPair',
				eyebrow: 'What you would do',
				title: 'Two jobs, and you can start either',
				lede: 'Photo catches the moments. Video gathers short clips the team cuts into a recap or a Reel. You can try one Sunday of either, or both.',
				columns: [doColumn('photo', 'Catch the moment'), doColumn('video', 'Gather the clips')]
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
