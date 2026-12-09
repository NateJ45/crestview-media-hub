// The band area's help words (docs/REFERENCE.md "Band learning path and help cards"): a short
// learning path that says how each band answer works, and a few help cards for the usual trouble.
// Pure and generic on purpose: no names, positions, songs or dates. Neither one writes anything,
// neither one touches the Training tab, and a leader's own words (a published `path` document with
// the slug `band`) win over the path below (`bandPath`, server/band-path.ts).
import type { PanicCardView, PanicDeck } from './panic.js';
import type { PathStep } from './training-paths.js';

export const BAND_PATH_SLUG = 'band';
export const BAND_PATH_TITLE = 'How the band rota works';

/** Read-only steps: nothing here is ticked or signed off, so the kind is only a label. */
export const BAND_PATH_STEPS: readonly PathStep[] = [
	{
		id: 'confirm',
		kind: 'guide',
		title: 'Confirm: press "I\'ll be there" on My Sundays. Press it again to take it back.',
		ref: ''
	},
	{
		id: 'decline',
		kind: 'guide',
		title:
			'Decline: press "I can\'t make it". One button then tells the worship leader, who finds cover.',
		ref: ''
	},
	{
		id: 'after-all',
		kind: 'guide',
		title:
			'Changed your mind: while the seat is still open, "I can make it after all" puts you back.',
		ref: ''
	},
	{
		id: 'offer',
		kind: 'guide',
		title: 'Offer: press the button on an open seat you could fill. The worship leader decides.',
		ref: ''
	},
	{
		id: 'swap',
		kind: 'guide',
		title: 'Swap: ask to trade Sundays. Nothing changes until the worship leader says yes.',
		ref: ''
	},
	{
		id: 'checkin',
		kind: 'guide',
		title:
			'Check-in: on Me, say how often you can serve and when you are away, about once a quarter.',
		ref: ''
	}
];

/** Help cards for the band area. Roles, never people. */
const DRAFTS: { slug: string; title: string; tries: string[]; grab: string; fallback: string }[] = [
	{
		slug: 'band-seat-empty',
		title: 'A seat on the band is empty',
		tries: [
			'Look at the band rota for the Sunday: is the seat marked "Open"?',
			'On My Sundays, see if a seat is listed under "Open seats you could fill" for you.',
			'Offer for it if you play that position. The worship leader decides.',
			'Tell the worship leader straight away if it is this Sunday.'
		],
		grab: 'The worship leader',
		fallback: 'Play the service with the band you have. The worship leader sorts the rota after.'
	},
	{
		slug: 'band-key-wrong',
		title: 'The key on a setlist looks wrong',
		tries: [
			'Check the Setlists tab again: the key and tempo sit under each title.',
			'Look for "My key" beside the song. It may be your own key, not the band key.',
			'Open the chart link, if there is one, and compare.',
			'Ask the worship leader, who can edit the song.'
		],
		grab: 'The worship leader',
		fallback: 'Agree the key with the band leader at rehearsal and play that one.'
	},
	{
		slug: 'band-cannot-make-it',
		title: 'I can no longer make a Sunday',
		tries: [
			'On My Sundays, press "I can\'t make it" for that Sunday.',
			'Read who plays your position. They could cover.',
			'Press "Tell the worship leader". You do not need to ask anyone yourself.',
			'If it is within a day or two, also tell the worship leader directly.'
		],
		grab: 'The worship leader',
		fallback: 'If you cannot reach anyone, tell the band leader on the day as early as you can.'
	},
	{
		slug: 'band-not-on-list',
		title: 'My name or seat is not on the rota',
		tries: [
			'Check Me: it says whether you are on the band rota.',
			'Check the date: only the next eight Sundays show.',
			'Check your sign-in address is the one the worship leader added.',
			'Tell the worship leader what you see.'
		],
		grab: 'The worship leader',
		fallback: 'Ask the worship leader to add you or fix the seat.'
	}
];

/** The cards as `PanicCards` draws them (marked "Draft to check" until a leader has gone through them). */
export function bandHelpDeck(): PanicDeck {
	const cards: PanicCardView[] = DRAFTS.map((d) => ({
		slug: d.slug,
		title: d.title,
		job: '',
		draft: true,
		tries: d.tries.map((text) => ({ text, guide: null })),
		grab: d.grab,
		gear: [],
		fallback: d.fallback
	}));
	return { jobs: [], cards };
}
