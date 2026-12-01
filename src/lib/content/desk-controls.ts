// The sound desk trainer's words (DESIGN.md "Sound desk trainer"): the controls a volunteer
// actually needs on a 32-channel digital desk of the booth's type, each tied to the render
// set's control ids (src/lib/desk.ts). Facts only, checked against the maker's public quick
// start guide and written in our own words: never the maker's text, diagrams or lessons, and
// nothing about this church's own wiring, network, logins or serial numbers.
// The booth runs the LATEST firmware (Nathan, 2026-11-30), not the desk as first released: since
// 4.0 any input can reach any channel (user routing and each channel's own source), so never
// say a socket number equals a channel number, and check routing, DCA and mute group wording
// against the current release notes.
// Nathan checks every line against the real desk: until then `deskTrainerChecked` stays false
// and the page says "Being checked".
import { idRange } from '#lib/desk.js';
import { TRAINER_CHECKED } from '#lib/trainers.js';

/** True once Nathan has checked the words against the booth's desk (flip it in #lib/trainers.ts). */
export const deskTrainerChecked: boolean = TRAINER_CHECKED.desk;

export type DeskViewId =
	'operator-seat' | 'top-down' | 'closeup-channel-strip-section' | 'closeup-faders' | 'rear-panel';

export interface DeskView {
	id: DeskViewId;
	label: string;
	/** The picture's text alternative. */
	alt: string;
}

/** The views, in the order of the switch. The first is where the trainer opens. */
export const DESK_VIEWS: readonly DeskView[] = [
	{
		id: 'operator-seat',
		label: 'Seat',
		alt: "The sound desk from the operator's chair: channel faders along the front, the knobs for the selected channel at the back left, the screen in the middle at the back, and the main fader with the buttons for the whole desk on the right."
	},
	{
		id: 'top-down',
		label: 'Above',
		alt: 'The sound desk from straight above, with every control on the top in its place.'
	},
	{
		id: 'closeup-channel-strip-section',
		label: 'Knobs',
		alt: 'A close look at the knobs for the selected channel: gain and phantom power, low cut, gate, compressor, the four-band EQ, the bus sends and pan, above the first channel strips.'
	},
	{
		id: 'closeup-faders',
		label: 'Faders',
		alt: 'A close look at the first eleven channel strips, with the layer buttons on their left: meter, solo, name screen, mute and fader on each.'
	},
	{
		id: 'rear-panel',
		label: 'Back',
		alt: 'The back of the desk: power and the monitor outputs on the left, then the sixteen outputs and the thirty-two microphone inputs in two rows, with the card slot, network, MIDI, digital and AES50 sockets and the aux sockets underneath.'
	}
];

export const DEFAULT_VIEW: DeskViewId = 'operator-seat';

/** The signal line, from the person speaking to the room and the stream. */
export type SignalStep = 'mic' | 'gain' | 'eq' | 'fader' | 'main' | 'room' | 'stream';

export const SIGNAL_STEPS: readonly { id: SignalStep; label: string }[] = [
	{ id: 'mic', label: 'Mic' },
	{ id: 'gain', label: 'Gain' },
	{ id: 'eq', label: 'EQ' },
	{ id: 'fader', label: 'Fader' },
	{ id: 'main', label: 'Main' },
	{ id: 'room', label: 'Room' },
	{ id: 'stream', label: 'Stream' }
];

export type DeskArea = 'strip' | 'channel' | 'right' | 'rear';

export const DESK_AREAS: readonly { id: DeskArea; label: string }[] = [
	{ id: 'strip', label: 'The selected channel' },
	{ id: 'channel', label: 'Every channel strip' },
	{ id: 'right', label: 'The right-hand side' },
	{ id: 'rear', label: 'On the back' }
];

export interface DeskControl {
	/** Stable key for links (`?c=gain`) and, later, the drill. */
	key: string;
	/** The model's control ids; a group is lit as one. */
	ids: readonly string[];
	name: string;
	/** One sentence: what it does. */
	does: string;
	/** One sentence: when you touch it on a Sunday. */
	sunday: string;
	/** Optional honest advice: "Leave it alone unless...". */
	leave?: string;
	/** Its place on the signal line; null when it is not on the line (it helps you find things). */
	step: SignalStep | null;
	area: DeskArea;
	/** The view that shows it best, used when the current view cannot see it. */
	view: DeskViewId;
}

const c = (d: DeskControl) => d;

export const DESK_CONTROLS: readonly DeskControl[] = [
	// The selected channel: the knobs at the back left work on whichever channel is selected.
	c({
		key: 'gain',
		ids: ['strip_gain'],
		name: 'Gain',
		does: 'Sets how strong the signal from the microphone is as it comes into the selected channel.',
		sunday:
			'At sound check, so the loudest moments light most of the channel meter but never the top light.',
		leave:
			'Once the service starts, leave the gain where sound check put it and use the fader for loudness.',
		step: 'gain',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'phantom',
		ids: ['strip_48v'],
		name: '48V phantom power',
		does: 'Sends power up the cable to microphones that need it, such as many condenser mics.',
		sunday: 'Hardly ever: it is set once for each channel and saved with the scene.',
		leave:
			'Leave it alone unless a coordinator says a mic needs it, and pull that fader down first or the speakers thump.',
		step: 'mic',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'low-cut',
		ids: ['strip_lowcut', 'strip_lowcut_freq'],
		name: 'Low cut',
		does: 'Takes away the deep rumble below a frequency you set, like handling noise and stage thumps.',
		sunday: 'Rarely: it is usually on for speech and singing mics and saved with the scene.',
		step: 'eq',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'gate',
		ids: ['strip_gate_btn', 'strip_gate_threshold'],
		name: 'Gate',
		does: 'Closes the channel when its sound drops below the threshold, so a quiet mic adds no hiss or spill.',
		sunday: 'Rarely: it is set up once and saved with the scene.',
		leave:
			'Leave it alone unless a coordinator asks: set too high, it chops off the start of quiet words.',
		step: 'eq',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'compressor',
		ids: ['strip_comp_btn', 'strip_comp_threshold'],
		name: 'Compressor',
		does: 'Turns down the loudest moments of a voice or instrument so it sits more evenly in the mix.',
		sunday: 'Rarely: the threshold knob sets how loud a sound must get before it is turned down.',
		leave:
			'Leave it alone unless a coordinator asks: too much makes a voice sound squashed and flat.',
		step: 'eq',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'eq-band',
		ids: ['strip_eq_band_low', 'strip_eq_band_lomid', 'strip_eq_band_himid', 'strip_eq_band_high'],
		name: 'EQ band buttons',
		does: 'Choose which of the four tone bands, low, low mid, high mid or high, the EQ knobs change.',
		sunday: 'When you adjust the tone of a voice, once a coordinator has shown you how.',
		step: 'eq',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'eq-freq',
		ids: ['strip_eq_freq'],
		name: 'EQ frequency',
		does: 'Moves the chosen band up or down the range, from deep bass to bright treble.',
		sunday: 'With EQ gain, to find the part of a voice that sounds boomy or harsh.',
		step: 'eq',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'eq-gain',
		ids: ['strip_eq_gain'],
		name: 'EQ gain',
		does: 'Boosts or cuts the chosen band, so that part of the sound gets louder or quieter.',
		sunday:
			'Small cuts fix most problems: try turning a boomy or harsh band down before turning anything up.',
		step: 'eq',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'eq-width',
		ids: ['strip_eq_q'],
		name: 'EQ width (Q)',
		does: 'Sets how wide the chosen band is: narrow for one problem note, wide for a gentle change.',
		sunday: 'Rarely: the width that is already set works most of the time.',
		step: 'eq',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'bus-sends',
		ids: [
			...idRange('strip_bus_send_', 1, 4),
			'strip_bus_sendsel_1_4',
			'strip_bus_sendsel_5_8',
			'strip_bus_sendsel_9_12',
			'strip_bus_sendsel_13_16'
		],
		name: 'Bus sends',
		does: 'Four knobs set how much of the selected channel goes to other mixes, like stage monitors; the buttons pick which four.',
		sunday: 'When a singer asks to hear more of themselves in their monitor.',
		step: null,
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'pan',
		ids: ['strip_pan'],
		name: 'Pan',
		does: 'Places the selected channel to the left or right in the main stereo mix.',
		sunday: 'Rarely: speech mics stay in the middle.',
		step: 'main',
		area: 'strip',
		view: 'closeup-channel-strip-section'
	}),

	// Every channel strip: the same controls on each of the sixteen strips.
	c({
		key: 'select',
		ids: ['ch01_select'],
		name: 'Select',
		does: 'Picks a channel, so the knobs at the back left and the screen work on that channel.',
		sunday:
			'Often: press it before you touch gain, EQ or the bus sends, and check the screen shows the right name.',
		step: null,
		area: 'channel',
		view: 'closeup-channel-strip-section'
	}),
	c({
		key: 'meter',
		ids: ['ch01_meter'],
		name: 'Channel meter',
		does: 'Lights up with how much signal the channel is getting; the top light warns it is too strong.',
		sunday:
			'Watch it at sound check and through the service: a dark meter means no sound is reaching that channel.',
		step: 'gain',
		area: 'channel',
		view: 'closeup-faders'
	}),
	c({
		key: 'solo',
		ids: ['ch01_solo'],
		name: 'Solo',
		does: 'Lets you hear one channel on its own in your headphones, without changing what the room hears.',
		sunday:
			'When something sounds wrong and you want to find which channel it is; press it again to turn it off.',
		step: null,
		area: 'channel',
		view: 'closeup-faders'
	}),
	c({
		key: 'name-screen',
		ids: ['ch01_scribble'],
		name: 'Name screen',
		does: 'A small screen on each strip showing the name and colour of what is on that fader.',
		sunday: 'Every time you reach for a fader: read the name first.',
		step: null,
		area: 'channel',
		view: 'closeup-faders'
	}),
	c({
		key: 'mute',
		ids: ['ch01_mute'],
		name: 'Mute',
		does: 'Switches the channel off while it is lit, and back on when you press it again.',
		sunday: 'Often: unmute a mic just before someone speaks, and mute it when they finish.',
		step: 'fader',
		area: 'channel',
		view: 'closeup-faders'
	}),
	c({
		key: 'fader',
		ids: ['ch01_fader'],
		name: 'Channel fader',
		does: 'Sets how loud the channel is in the mix; the line marked 0 is unity, a normal place to start.',
		sunday: 'All through the service: small, slow moves, and watch the person, not the desk.',
		step: 'fader',
		area: 'channel',
		view: 'closeup-faders'
	}),
	c({
		key: 'layers',
		ids: ['layer_ch_1_16', 'layer_ch_17_32', 'layer_aux_usb', 'layer_bus_master'],
		name: 'Layer buttons',
		does: 'Change what the sixteen faders control: channels 1 to 16, channels 17 to 32, the aux inputs, or the bus masters.',
		sunday:
			'When the channel you need is not in front of you: press a layer, then read the name screens.',
		step: null,
		area: 'channel',
		view: 'closeup-faders'
	}),

	// The right-hand side: the parts that work on the whole desk.
	c({
		key: 'bus-dca',
		ids: idRange('bus', 1, 8, 0, '_fader'),
		name: 'Bus and DCA faders',
		does: 'Eight faders that show either the bus mixes or the DCA groups, picked by the layer buttons beside them.',
		sunday:
			'A DCA brings a whole group, like all the singers, up or down; press its Select to see that group on the left faders.',
		step: null,
		area: 'right',
		view: 'top-down'
	}),
	c({
		key: 'mute-groups',
		ids: idRange('mute_group_', 1, 6),
		name: 'Mute groups',
		does: 'Six buttons that each mute a whole set of channels at once, like all the band mics.',
		sunday: 'Only if a coordinator has set them up, for example to mute the band between songs.',
		step: 'fader',
		area: 'right',
		view: 'top-down'
	}),
	c({
		key: 'main',
		ids: ['main_fader'],
		name: 'Main fader',
		does: 'Sets the level of the main mix, which is what goes out to the room.',
		sunday: 'Mostly not: leave it where it is set and mix with the channel faders.',
		leave:
			'Leave it alone unless the whole room is too loud or too quiet, and then move it slowly.',
		step: 'main',
		area: 'right',
		view: 'top-down'
	}),
	c({
		key: 'headphones',
		ids: ['phones_level'],
		name: 'Headphones level',
		does: 'Sets how loud your headphones are, including any channel you solo.',
		sunday: 'Turn it down before you put the headphones on, then bring it up slowly.',
		step: null,
		area: 'right',
		view: 'top-down'
	}),
	c({
		key: 'screen',
		ids: ['screen'],
		name: 'Screen',
		does: "Shows the selected channel's settings and the desk's pages, like meters, routing and setup.",
		sunday: 'Glance at it to check which channel is selected before you change anything.',
		step: null,
		area: 'right',
		view: 'top-down'
	}),
	c({
		key: 'screen-knobs',
		ids: idRange('screen_enc_', 1, 6),
		name: 'Screen knobs',
		does: 'The six knobs under the screen change whatever setting is shown just above each one.',
		sunday: 'Rarely, unless a coordinator is walking you through a page.',
		leave:
			'Leave them alone unless you know which page is open: they can change settings you cannot see anywhere else.',
		step: null,
		area: 'right',
		view: 'top-down'
	}),
	c({
		key: 'scenes',
		ids: ['scene_view', 'scene_undo', 'scene_prev', 'scene_next', 'scene_go'],
		name: 'Scenes',
		does: 'Save and load the whole setup of the desk, every level, name and setting, as a scene.',
		sunday: 'Only to load the Sunday scene before the service, if a coordinator asks you to.',
		leave:
			'Never press Go during a service unless you are told to: loading a scene changes every channel at once.',
		step: null,
		area: 'right',
		view: 'top-down'
	}),

	// On the back.
	c({
		key: 'mic-inputs',
		ids: idRange('rear_in_', 1, 32, 2),
		name: 'Mic inputs',
		does: 'Thirty-two microphone sockets; the routing decides which channel each reaches, so trust the name screen, not the number.',
		sunday: 'Usually nothing: if a mic is silent, check its cable is pushed in until it clicks.',
		leave:
			'Leave the cables where they are unless a coordinator asks: moving one can put that voice on the wrong channel.',
		step: 'mic',
		area: 'rear',
		view: 'rear-panel'
	}),
	c({
		key: 'aes50',
		ids: ['rear_aes50_a', 'rear_aes50_b'],
		name: 'AES50 ports',
		does: 'Two sockets that carry many channels at once, to and from a stage box, over one cable.',
		sunday: 'Nothing: if a stage box is in use, its inputs reach the desk through here.',
		leave:
			'Never unplug these during a service: every channel on that stage box would go silent at once.',
		step: 'mic',
		area: 'rear',
		view: 'rear-panel'
	}),
	c({
		key: 'outputs',
		ids: idRange('rear_out_', 1, 16, 2),
		name: 'Outputs',
		does: 'Sixteen sockets that send sound out of the desk, to the speakers and anywhere else that needs a feed.',
		sunday: 'Nothing: they are set up once and left alone.',
		leave: 'Leave them alone unless a coordinator asks: unplugging one can silence a speaker.',
		step: 'room',
		area: 'rear',
		view: 'rear-panel'
	}),
	c({
		key: 'network',
		ids: ['rear_ethernet'],
		name: 'Network port',
		does: 'Lets a laptop or tablet control the desk from elsewhere in the room.',
		sunday: 'Nothing, unless someone is mixing from a tablet.',
		leave: 'Leave it plugged in: pulling it out cuts off any tablet that is mixing.',
		step: null,
		area: 'rear',
		view: 'rear-panel'
	})
];

/** Every model id the words point at (the server keeps only these from the control map). */
export const DESK_IDS: ReadonlySet<string> = new Set(DESK_CONTROLS.flatMap((d) => d.ids));

export const controlByKey = (key: string | null | undefined) =>
	DESK_CONTROLS.find((d) => d.key === key);
