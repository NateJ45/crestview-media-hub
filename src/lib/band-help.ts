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
		title: 'Confirm: press "I\'ll be there" on the My seats page. Press it again to take it back.',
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
		id: 'practice-page',
		kind: 'guide',
		title:
			'Practise: the "This week" tab has the songs in order, with key, tempo, links and the Spotify playlist.',
		ref: ''
	},
	{
		id: 'checkin',
		kind: 'guide',
		title:
			'Check-in: on Me, say how often you can serve, once a quarter. Mark days away on My Schedule.',
		ref: ''
	},
	{
		id: 'course-101',
		kind: 'course',
		title: 'Take the course "Band 101: Serving in the worship band".',
		ref: 'band-101'
	},
	{
		id: 'course-practice',
		kind: 'course',
		title: 'Take the course "Practising in the week".',
		ref: 'band-practice'
	},
	{
		id: 'guide-practice',
		kind: 'guide',
		title: 'Read the weekly practice checklist.',
		ref: 'worship/band/weekly-practice-checklist'
	},
	{
		id: 'course-together',
		kind: 'course',
		title: 'Take the course "Playing together".',
		ref: 'band-together'
	},
	{
		id: 'course-av',
		kind: 'course',
		title: 'Take the course "Working with the AV team and pastors".',
		ref: 'band-av-pastors'
	},
	{
		id: 'guide-band',
		kind: 'guide',
		title: 'Browse the band guides: charts, cues, monitors and when something goes wrong.',
		ref: 'worship/band'
	},
	{
		id: 'course-choir',
		kind: 'course',
		title: 'In the choir? Take the course "Choir 101: Singing in the choir".',
		ref: 'choir-101'
	},
	{
		id: 'guide-choir',
		kind: 'guide',
		title: 'In the choir? Read the choir basics.',
		ref: 'worship/choir-basics'
	}
];

/** Help cards for the band area. Roles, never people. */
const DRAFTS: { slug: string; title: string; tries: string[]; grab: string; fallback: string }[] = [
	{
		slug: 'band-seat-empty',
		title: 'A seat on the band is empty',
		tries: [
			'Look at the band rota for the Sunday: is the seat marked "Open"?',
			'On the My seats page, see if a seat is listed under "Open seats you could fill" for you.',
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
			'On the My seats page, press "I can\'t make it" for that Sunday.',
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
	},

	{
		slug: 'band-no-monitor',
		title: 'I cannot hear myself in my monitor or in-ears',
		tries: [
			'Wedge: step back in front of it. In-ears: check the earphones are fully in and the pack is on and turned up.',
			'If you mix your own in-ears, check your own channel is not muted or turned right down.',
			'Give the sound team the agreed "more" signal, pointing at what you need. One change at a time.',
			'Keep playing from what you can hear: the drums, the leader and the room.'
		],
		grab: 'The sound team',
		fallback:
			'Play the song through with what you can hear and sort the mix with the sound team before the next song.'
	},
	{
		slug: 'band-feedback',
		title: 'There is a howl or squeal (feedback)',
		tries: [
			'If you are holding a mic, point it up and away from the wedges. Never hold it down at your side.',
			'Step back from the wedge if you are close to it.',
			'Leave the fix to the sound team. They will pull the level down.'
		],
		grab: 'The sound team',
		fallback:
			'Put the mic in its stand, keep going, and tell the sound team after the song where you were standing.'
	},
	{
		slug: 'band-no-sound',
		title: 'My instrument makes no sound in the room',
		tries: [
			'Check your volume knob, mute switch and tuner pedal (many tuners mute while on).',
			'Check the cable is in at both ends and the pedal or pickup battery is not flat.',
			'Give the sound team the agreed "problem" signal. Do not unplug and replug while the channel is open.',
			'Keep your hands still until they have checked their side.'
		],
		grab: 'The sound team',
		fallback:
			'Sit this song out quietly and fix it between songs. Tell the sound team before you swap a cable.'
	},
	{
		slug: 'band-wrong-key',
		title: 'I am in the wrong key or the capo is wrong',
		tries: [
			'Stop playing quietly. The band carries on without you.',
			'Check the chart for the band key and the capo fret you wrote at the top.',
			'Move the capo or the keyboard transpose, and check it against the next chord the band plays.',
			'Come back in at the start of the next section.'
		],
		grab: 'The worship leader',
		fallback:
			"Sit the song out and set up for the next one. Check every song's key and capo before the service next time."
	},
	{
		slug: 'band-lost-place',
		title: 'I have lost my place in the song',
		tries: [
			'Keep the beat. Do not stop dead or go back.',
			'Play the home chord (the 1) quietly, or drop out for a moment.',
			'Watch the worship leader and listen to the drums and bass.',
			'Come back in at the start of the next section.'
		],
		grab: 'The worship leader',
		fallback:
			'Stay out until the next chorus starts, then join it. Mark the tricky spot on your chart after the service.'
	},
	{
		slug: 'band-wrong-slide',
		title: 'The lyrics on screen are wrong or behind',
		tries: [
			'Keep singing and playing the song as rehearsed. The congregation follows the band.',
			'If the leader changed the plan, a clear spoken cue like "chorus again" helps the slides operator too.',
			'Do not wave or call out to the booth.',
			'Tell the worship leader after the song which part was wrong.'
		],
		grab: 'The worship leader',
		fallback:
			"Carry on. After the service, check the song map the slides team has matches the band's."
	},
	{
		slug: 'band-out-of-tune',
		title: 'My instrument is out of tune',
		tries: [
			'Between songs, mute and tune with a clip-on or pedal tuner. Never tune out loud.',
			'If a capo is on, tune again with it on.',
			'Mid-song, play less or drop out until the gap rather than tune.',
			'Keyboard players: check the transpose button is off.'
		],
		grab: 'The worship leader',
		fallback: 'Sit out the rest of the song and tune properly in the next gap.'
	},
	{
		slug: 'band-broken-string',
		title: 'A string broke or a pedal died',
		tries: [
			'Keep playing if you can, around the missing string or with a plainer sound.',
			'If you cannot, stop quietly and let the band carry on.',
			'Tell the sound team before you unplug or swap anything, so they can mute you first.',
			'Fix it or swap to your spare in the next gap.'
		],
		grab: 'The sound team',
		fallback:
			'Sit out until there is a gap long enough to fix it. Tell the worship leader after the service.'
	},
	{
		slug: 'band-click-off',
		title: 'The click or guide is out of step with the band',
		tries: [
			'Follow the worship leader and the drummer, not the click.',
			'Drummer: if the click is clearly wrong, ask the sound team to take it out of the mix with the agreed signal.',
			'Do not try to pull the band back to the click mid-song.',
			'Sort it out with the sound team after the song.'
		],
		grab: 'The sound team',
		fallback:
			'Play the rest of the set without the click, following the drummer, and check the settings after the service.'
	},
	{
		slug: 'band-too-loud',
		title: 'The sound team says the band is too loud',
		tries: [
			'Turn your amp down or point it away from the congregation and the mics.',
			'Drummer: play with a lighter touch and use the hi-hat more than the cymbals.',
			'Ask for a little more of what you need in your monitor instead of turning your own amp up.',
			'Agree a level with the sound team at the next sound check.'
		],
		grab: 'The sound team',
		fallback:
			"Follow the sound team's ask for this service. They can hear the room and you cannot from the stage."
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
