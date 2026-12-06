// The live production switcher's front panel (docs/REFERENCE.md "Panel trainers"): a four-input
// switcher of the ATEM SDI Pro ISO kind, drawn here as our own simplified picture, not the
// maker's artwork. Every word is generic and factual about what such a control does and when a
// volunteer touches it on a Sunday, in our own plain language. The words are being checked
// against the unit at the booth: they stay "Being checked" until a leader ticks the panel's mark
// in Hub settings ("Checked at the booth", key `panel-atem-sdi-pro-iso`). Nothing here names this
// church's wiring, network or logins.
import type { Panel, PanelControl, PanelGroup } from './types.js';

/** The size of every button's hit area, in panel units (44px at the smallest drawing). */
const B = 72;
/** The gap between neighbours in a row. */
const PITCH = 88;

const row = (x0: number, y: number, n: number) =>
	Array.from({ length: n }, (_, i) => ({ x: x0 + i * PITCH, y, w: B, h: B }));

const groups: PanelGroup[] = [
	{ id: 'sources', label: 'Program and preview', box: { x: 24, y: 24, w: 368, h: 216 } },
	{ id: 'take', label: 'Take', box: { x: 416, y: 24, w: 288, h: 216 } },
	{ id: 'transition', label: 'Transition style', box: { x: 24, y: 256, w: 368, h: 128 } },
	{ id: 'keys', label: 'Key', box: { x: 416, y: 256, w: 288, h: 128 } },
	{ id: 'audio', label: 'Audio', box: { x: 728, y: 24, w: 488, h: 400 } },
	{ id: 'status', label: 'Status', box: { x: 24, y: 400, w: 368, h: 176 } },
	{ id: 'record', label: 'Record and stream', box: { x: 416, y: 400, w: 288, h: 176 } },
	{ id: 'outputs', label: 'Outputs and sockets', box: { x: 728, y: 440, w: 488, h: 136 } }
];

const programRow = row(40, 64, 4).map((box, i): PanelControl => ({
	id: `pgm-${i + 1}`,
	label: `Program ${i + 1}`,
	short: `PGM ${i + 1}`,
	shape: 'button',
	box,
	group: 'sources',
	words: {
		what: `Puts input ${i + 1} on air at once, with no transition. The lit button in this row is the picture people watching see right now.`,
		sunday:
			'Rarely pressed in a service. You use it when the shot you want is already wrong and cannot wait, or to fix a mistake fast.',
		wrong:
			'Pressing this instead of the Preview row changes what the stream shows immediately, so a wrong press is seen by everyone. Press Preview first, then Cut or Auto.'
	}
}));

const previewRow = row(40, 152, 4).map((box, i): PanelControl => ({
	id: `prv-${i + 1}`,
	label: `Preview ${i + 1}`,
	short: `PRV ${i + 1}`,
	shape: 'button',
	box,
	group: 'sources',
	words: {
		what: `Lines up input ${i + 1} as the next shot. It shows on the preview monitor but not on the stream until you Cut or Auto.`,
		sunday:
			'This is the row you press most. Choose the next shot here, check it on the preview, then take it when the moment comes.',
		wrong:
			'If the preview shows the wrong camera, press the right Preview button before you take it. Nothing reaches the stream until the take.'
	}
}));

const audioOn = row(752, 64, 4).map((box, i): PanelControl => ({
	id: `aud-on-${i + 1}`,
	label: `Audio on, input ${i + 1}`,
	short: `On ${i + 1}`,
	shape: 'button',
	box,
	group: 'audio',
	words: {
		what: `Turns the sound that arrives with input ${i + 1} on or off in the mix that goes to the stream and the recording.`,
		sunday:
			'Check these at the start. If sound comes from another desk, the inputs you do not need are usually left off so nothing doubles up.',
		wrong:
			'Sound that is doubled, echoing or missing in the stream often starts here: an input that should be off is on, or the one you rely on is off.'
	}
}));

const audioLevel = row(752, 160, 4).map((box, i): PanelControl => ({
	id: `aud-level-${i + 1}`,
	label: `Audio level, input ${i + 1}`,
	short: `Level ${i + 1}`,
	shape: 'fader',
	box: { ...box, h: 240 },
	group: 'audio',
	words: {
		what: `Sets how loud input ${i + 1} is in the stream mix. Up is louder, down is quieter.`,
		sunday:
			'Set it once at sound check and leave it. If the main sound comes from the sound desk, small moves only, and only if the stream sounds wrong.',
		wrong:
			'A fader pushed to the top can make the stream distort. Pulled to the bottom, that input is silent even if its On button is lit.'
	}
}));

export const ATEM_SDI_PRO_ISO: Panel = {
	id: 'atem-sdi-pro-iso',
	name: 'Live production switcher',
	kind: 'A four-input live production switcher with a built-in stream and record',
	line: 'Look round the switcher: the program and preview rows, Cut and Auto, audio, record and stream.',
	job: 'stream',
	width: 1240,
	height: 600,
	groups,
	controls: [
		...programRow,
		...previewRow,
		{
			id: 'cut',
			label: 'Cut',
			shape: 'button',
			box: { x: 440, y: 64, w: B, h: B },
			group: 'take',
			words: {
				what: 'Swaps the preview shot onto the stream instantly, with no fade. The old program shot becomes the new preview.',
				sunday:
					'The everyday take. Line the next shot up on Preview, then press Cut when the moment comes, such as when a speaker starts or a song begins.',
				wrong:
					'Cut is fast, so it shows exactly what the preview shows. If the preview is on the wrong shot, you have cut to the wrong shot.'
			}
		},
		{
			id: 'auto',
			label: 'Auto',
			shape: 'button',
			box: { x: 528, y: 64, w: B, h: B },
			group: 'take',
			words: {
				what: 'Makes the same swap as Cut, but with the chosen transition style (a dissolve, for example) over a short, set time.',
				sunday:
					'Use it for gentler changes, such as moving from a wide shot to a close one during a quiet song. Pick the style first, then press Auto.',
				wrong:
					'If it cuts when you wanted a fade, check which transition style is lit. If a slow transition is still running, wait for it to finish before the next one.'
			}
		},
		{
			id: 'ftb',
			label: 'Fade to black',
			short: 'FTB',
			shape: 'button',
			box: { x: 616, y: 64, w: B, h: B },
			group: 'take',
			words: {
				what: 'Fades the whole program output down to black. Press it again to fade back up to the picture.',
				sunday:
					'For the very end of the stream, or a planned break. It is a deliberate finish, not a fix for a wrong shot.',
				wrong:
					'If the stream is black and nothing else looks wrong, check whether this button is lit. Pressing it again fades the picture back.'
			}
		},
		{
			id: 'style-mix',
			label: 'Mix transition',
			short: 'Mix',
			shape: 'button',
			box: { x: 40, y: 296, w: B, h: B },
			group: 'transition',
			words: {
				what: 'Chooses a dissolve for Auto: one picture melts into the next.',
				sunday: 'The usual style for a calm service. Set it before the service and leave it.',
				wrong:
					'Choosing a style does not change the picture. It only changes what Auto does next, so a different lit style explains a transition that looks unfamiliar.'
			}
		},
		{
			id: 'style-dip',
			label: 'Dip transition',
			short: 'Dip',
			shape: 'button',
			box: { x: 128, y: 296, w: B, h: B },
			group: 'transition',
			words: {
				what: 'Chooses a dip for Auto: the picture goes through a colour or a graphic and then comes up on the new shot.',
				sunday: 'Seldom needed on a Sunday. It is a stronger, more noticeable change than a mix.',
				wrong:
					'If Auto suddenly flashes a colour between shots, this style is lit. Press Mix to go back to the gentle dissolve.'
			}
		},
		{
			id: 'style-wipe',
			label: 'Wipe transition',
			short: 'Wipe',
			shape: 'button',
			box: { x: 216, y: 296, w: B, h: B },
			group: 'transition',
			words: {
				what: 'Chooses a wipe for Auto: a moving edge reveals the new shot over the old one.',
				sunday: 'Rarely used in worship. It draws attention to itself.',
				wrong:
					'A moving edge across the picture means a wipe is chosen. Press Mix if you want the calm dissolve back.'
			}
		},
		{
			id: 'style-dve',
			label: 'DVE transition',
			short: 'DVE',
			shape: 'button',
			box: { x: 304, y: 296, w: B, h: B },
			group: 'transition',
			words: {
				what: 'Chooses a picture effect for Auto, where the shots push, squeeze or slide as they change.',
				sunday: 'Hardly ever used in a service. It is for special graphics-style changes.',
				wrong:
					'If shots slide or shrink as they change, this style is lit. Press Mix to return to the plain dissolve.'
			}
		},
		{
			id: 'key-next',
			label: 'Key on next transition',
			short: 'Key next',
			shape: 'button',
			box: { x: 440, y: 296, w: B, h: B },
			group: 'keys',
			words: {
				what: 'Includes the key, a graphic laid over the picture such as a name caption, in the next transition, so it comes on or goes off with it.',
				sunday:
					'Use it when a caption or lower third should appear along with the next shot change rather than on its own.',
				wrong:
					'A caption that appears or disappears on the next Cut or Auto when you did not expect it is this button lit. Press it again to take it out.'
			}
		},
		{
			id: 'key-air',
			label: 'Key on air',
			short: 'Key air',
			shape: 'button',
			box: { x: 528, y: 296, w: B, h: B },
			group: 'keys',
			words: {
				what: 'Puts the key (the graphic over the picture) on or off the stream straight away, without waiting for a transition.',
				sunday:
					'For a caption you want to show or remove at a precise moment. Lit means viewers can see it now.',
				wrong:
					'If a caption stays on the stream after it should have gone, check this button. Pressing it takes the key off.'
			}
		},
		...audioOn,
		...audioLevel,
		{
			id: 'aud-master',
			label: 'Master audio level',
			short: 'Master',
			shape: 'fader',
			box: { x: 1120, y: 160, w: B, h: 240 },
			group: 'audio',
			words: {
				what: 'Sets the overall loudness of the stream and recording mix, after the individual inputs are blended.',
				sunday:
					'Leave it where sound check set it. It is the last thing to touch, because it changes every input at once.',
				wrong:
					'A master that is too high distorts the whole stream, and too low makes everything quiet for viewers even though the room sounds fine.'
			}
		},
		{
			id: 'status',
			label: 'Status display',
			shape: 'screen',
			box: { x: 40, y: 440, w: 336, h: 104 },
			group: 'status',
			words: {
				what: 'A small screen that shows what the unit is doing: which source is on air, and whether it is recording or streaming.',
				sunday:
					'Glance at it before and during the service to confirm the stream and the recording are running.',
				wrong:
					'If the screen does not show the stream or the recording as running when you expect it to, start them, or tell the leader. A screen that shows nothing means check the power.'
			}
		},
		{
			id: 'record',
			label: 'Record',
			shape: 'round',
			box: { x: 440, y: 456, w: B, h: B },
			group: 'record',
			words: {
				what: 'Starts or stops saving the program picture and its sound to the connected drive.',
				sunday:
					'Start it before the service begins so the opening is not missed, and stop it only after the service has ended.',
				wrong:
					'A recording that has not started saves nothing. Check the status display shows recording, and that a drive with free space is plugged in.'
			}
		},
		{
			id: 'stream',
			label: 'Stream',
			shape: 'round',
			box: { x: 528, y: 456, w: B, h: B },
			group: 'record',
			words: {
				what: 'Starts or stops sending the program picture and sound out to the streaming service, once the stream has been set up on the unit.',
				sunday:
					'Press it at the time the stream should begin, and again only when the stream has really ended. Stopping it early cuts viewers off.',
				wrong:
					'If viewers cannot see anything, check the status display shows streaming, that the network cable is in, and that the streaming service shows you as live.'
			}
		},
		{
			id: 'out-program',
			label: 'Program output',
			short: 'Program',
			shape: 'button',
			box: { x: 752, y: 480, w: B, h: B },
			group: 'outputs',
			words: {
				what: 'Makes the unit’s monitor output show the on-air picture by itself, full screen.',
				sunday:
					'Handy for checking exactly what viewers see, for instance on a screen at the back of the room.',
				wrong:
					'If a monitor shows one picture when you expected several, this output choice is lit. Press Multiview to see all the sources.'
			}
		},
		{
			id: 'out-multiview',
			label: 'Multiview output',
			short: 'Multi',
			shape: 'button',
			box: { x: 840, y: 480, w: B, h: B },
			group: 'outputs',
			words: {
				what: 'Makes the unit’s monitor output show a grid of every source at once, with program and preview marked.',
				sunday:
					'The usual choice for the person at the switcher: you can see every shot and which one is on air.',
				wrong:
					'If the monitor shows a single full-screen picture rather than a grid, press this to get the grid back.'
			}
		},
		{
			id: 'port-drive',
			label: 'Recording drive socket',
			short: 'Drive',
			shape: 'port',
			box: { x: 1016, y: 480, w: B, h: B },
			group: 'outputs',
			words: {
				what: 'The socket where the drive that holds the recording plugs in.',
				sunday:
					'Check the drive is plugged in and has room before the service. Do not pull it out while a recording is running.',
				wrong:
					'If recording will not start or stops, the drive may be unplugged, full or not recognised. Tell a leader rather than unplugging things mid-service.'
			}
		},
		{
			id: 'port-network',
			label: 'Network socket',
			short: 'Network',
			shape: 'port',
			box: { x: 1104, y: 480, w: B, h: B },
			group: 'outputs',
			words: {
				what: 'The socket for the network cable. The stream travels out to the internet through it.',
				sunday:
					'Before the service, make sure the cable is firmly in. It is not something you touch once the service is running.',
				wrong:
					'A loose or unplugged cable stops the stream from leaving the building even when everything on the unit looks fine.'
			}
		}
	]
};
