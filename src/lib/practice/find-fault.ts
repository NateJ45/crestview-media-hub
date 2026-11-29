// "Find the fault": a drawn, generic desk (not a copy of any product's panel) and a symptom.
// The answer is the one control that explains it. Pure.
import { clampScore, passed } from './drills.js';

export interface Channel {
	id: string;
	name: string;
	muted: boolean;
	/** 0 to 100; 75 is the usual mark. */
	fader: number;
	/** 0 to 100, what the meter shows coming in. */
	level: number;
}

export interface Desk {
	/** Which bank of channels is showing. */
	layer: 'A' | 'B';
	sendsOnFaders: boolean;
	channels: readonly Channel[];
	main: { muted: boolean; fader: number };
}

/** A control the person can tap: 'mute:<ch>', 'fader:<ch>', 'layer', 'sends', 'main-mute', 'main-fader'. */
export type ControlId = string;

export interface Fault {
	id: string;
	symptom: string;
	desk: Desk;
	answer: ControlId;
	explain: string;
	/** A guide slug to link when the team has one; generic. */
	guide: string;
}

const NAMES: [string, string][] = [
	['pulpit', 'Pulpit'],
	['reader', 'Reader'],
	['choir', 'Choir'],
	['piano', 'Piano'],
	['video', 'Video']
];

const healthy = (): Channel[] =>
	NAMES.map(([id, name]) => ({ id, name, muted: false, fader: 75, level: 55 }));

function desk(patch: Partial<Desk> = {}, channel?: [string, Partial<Channel>]): Desk {
	const channels = healthy().map((c) =>
		channel && c.id === channel[0] ? { ...c, ...channel[1] } : c
	);
	return {
		layer: 'A',
		sendsOnFaders: false,
		channels,
		main: { muted: false, fader: 75 },
		...patch
	};
}

export const FAULTS: readonly Fault[] = [
	{
		id: 'muted-reader',
		symptom: "The reader's mic is silent in the room. Their meter is moving.",
		desk: desk({}, ['reader', { muted: true }]),
		answer: 'mute:reader',
		explain: 'The meter shows sound arriving, but the channel is muted, so it goes no further.',
		guide: 'mixer-basics'
	},
	{
		id: 'fader-down',
		symptom: 'The piano cannot be heard, although someone is playing it.',
		desk: desk({}, ['piano', { fader: 0 }]),
		answer: 'fader:piano',
		explain: 'The signal arrives and the channel is not muted, but its fader is all the way down.',
		guide: 'mixer-basics'
	},
	{
		id: 'main-down',
		symptom: 'Nothing at all comes out of the room speakers, yet every channel meter moves.',
		desk: desk({ main: { muted: false, fader: 0 } }),
		answer: 'main-fader',
		explain: 'Every channel feeds the main fader. With it down, none of them reach the speakers.',
		guide: 'mixer-basics'
	},
	{
		id: 'main-muted',
		symptom: 'The whole room went quiet at once. The faders look as they usually do.',
		desk: desk({ main: { muted: true, fader: 75 } }),
		answer: 'main-mute',
		explain: 'The main output is muted. Faders can look perfect while it is.',
		guide: 'mixer-basics'
	},
	{
		id: 'sends',
		symptom: 'The faders have jumped to odd places and moving them changes nothing in the room.',
		desk: {
			...desk({ sendsOnFaders: true }),
			channels: healthy().map((c, i) => ({ ...c, fader: [20, 90, 5, 60, 35][i] }))
		},
		answer: 'sends',
		explain:
			'Sends on faders is on, so the faders are setting a monitor mix, not the room. Switch it off.',
		guide: 'monitor-mixes'
	},
	{
		id: 'layer',
		symptom: 'The video clip plays with no sound, and you cannot find its channel up front.',
		desk: desk({ layer: 'B' }),
		answer: 'layer',
		explain:
			'The desk is showing the second bank of channels. Switch back to the first before changing anything.',
		guide: 'mixer-basics'
	}
];

/** The whole desk in words, the text alternative. */
export function deskWords(d: Desk): string[] {
	return [
		`Channel bank: ${d.layer === 'A' ? 'first (A)' : 'second (B)'}.`,
		`Sends on faders: ${d.sendsOnFaders ? 'on' : 'off'}.`,
		...d.channels.map(
			(c) =>
				`${c.name}: ${c.muted ? 'muted' : 'not muted'}, fader ${faderWords(c.fader)}, meter ${c.level > 20 ? 'moving' : 'still'}.`
		),
		`Main: ${d.main.muted ? 'muted' : 'not muted'}, fader ${faderWords(d.main.fader)}.`
	];
}

export function faderWords(v: number): string {
	if (v <= 3) return 'all the way down';
	if (v < 55) return 'low';
	if (v <= 85) return 'at the usual mark';
	return 'high';
}

export function controlName(d: Desk, id: ControlId): string {
	if (id === 'layer') return 'the channel bank switch';
	if (id === 'sends') return 'sends on faders';
	if (id === 'main-mute') return 'the main mute';
	if (id === 'main-fader') return 'the main fader';
	const [kind, ch] = id.split(':');
	const name = d.channels.find((c) => c.id === ch)?.name ?? ch;
	return kind === 'mute' ? `the ${name} mute` : `the ${name} fader`;
}

/** What a control does, for learn mode and a wrong tap. */
export function controlHelp(id: ControlId): string {
	if (id === 'layer') return 'Switches which bank of channels the faders control.';
	if (id === 'sends') return 'Turns the faders into a monitor mix instead of the room mix.';
	if (id === 'main-mute') return 'Silences everything going to the room.';
	if (id === 'main-fader') return 'Sets how loud the whole mix is in the room.';
	return id.startsWith('mute:')
		? 'Silences this one channel, even while its meter moves.'
		: 'Sets how much of this one channel goes into the mix.';
}

/** One entry per fault: how many taps it took to find it. First go = full, later = half. */
export function scoreFaults(tries: readonly number[]) {
	const score = tries.length
		? clampScore(tries.reduce((n, t) => n + (t === 1 ? 100 : t === 2 ? 50 : 25), 0) / tries.length)
		: 0;
	return { score, clean: tries.length > 0 && tries.every((t) => t === 1), passed: passed(score) };
}
