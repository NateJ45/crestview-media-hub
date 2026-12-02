// "Signal path": put the stages of a generic path in order. Placeholder paths only, nothing
// about this church's own equipment or network. Pure.
import { clampScore, passed, shuffled } from './drills.js';

export interface Stage {
	id: string;
	name: string;
	does: string;
}

export interface Path {
	id: string;
	title: string;
	job: string;
	stages: readonly Stage[];
}

const s = (id: string, name: string, does: string): Stage => ({ id, name, does });

export const PATHS: readonly Path[] = [
	{
		id: 'voice',
		title: 'A voice to the room',
		job: 'Sound',
		stages: [
			s('source', 'Voice', 'Someone speaks.'),
			s('input', 'Microphone and input', 'Turns the voice into a signal and brings it in.'),
			s('channel', 'Channel', 'Sets that one voice: gain, mute, fader.'),
			s('mix', 'Mix', 'Adds the channels together.'),
			s('output', 'Output and speakers', 'Sends the mix into the room.')
		]
	},
	{
		id: 'stream',
		title: 'A picture to someone at home',
		job: 'Stream',
		stages: [
			s('camera', 'Camera', 'Sees the room.'),
			s('switcher', 'Switcher', 'Chooses which picture goes out.'),
			s('encoder', 'Streaming computer', 'Packs picture and sound for the internet.'),
			s('service', 'Video service', 'Receives the stream and passes it on.'),
			s('viewer', 'Viewer', 'Watches, a little behind the room.')
		]
	},
	{
		id: 'slides',
		title: 'Words to the screen',
		job: 'ProPresenter',
		stages: [
			s('plan', 'Order of service', 'Says what comes and when.'),
			s('playlist', 'Playlist', 'Holds the slides in that order.'),
			s('slide', 'Live slide', 'The one you have just clicked.'),
			s('out', 'Screen output', 'Sends the slide to the screens.'),
			s('screen', 'Screen', 'The room reads it.')
		]
	},
	{
		id: 'photo',
		title: 'A photo to the team',
		job: 'Photo',
		stages: [
			s('shot', 'Take the shot', 'The moment is on the card.'),
			s('copy', 'Copy the card', 'Files reach a computer.'),
			s('pick', 'Pick the best', 'Only the good ones go on.'),
			s('edit', 'Light edit', 'Straighten and set exposure.'),
			s('share', 'Upload to the album', 'Others can use them.')
		]
	},
	{
		id: 'video',
		title: 'A clip to the feed',
		job: 'Video',
		stages: [
			s('record', 'Record the moments', 'Short, steady clips on the card.'),
			s('copy', 'Copy the card', 'Clips reach the editing computer.'),
			s('cut', 'Pick and cut', 'The best moments, in an order that works.'),
			s('words', 'Captions and sound', 'Words on screen, music under speech.'),
			s('post', 'Export and upload', 'The finished clip goes out.')
		]
	}
];

/** A starting order that is never already right. */
export function startOrder(path: Path, seed: number): Stage[] {
	for (let i = 0; i < 6; i++) {
		const out = shuffled(path.stages, seed + i * 17);
		if (out.some((st, j) => st.id !== path.stages[j].id)) return out;
	}
	return [...path.stages].reverse();
}

export const inPlace = (path: Path, order: readonly Stage[]): boolean[] =>
	order.map((st, i) => st.id === path.stages[i]?.id);

export function move<T>(items: readonly T[], from: number, to: number): T[] {
	const out = [...items];
	if (from < 0 || from >= out.length) return out;
	const at = Math.min(out.length - 1, Math.max(0, to));
	const [it] = out.splice(from, 1);
	out.splice(at, 0, it);
	return out;
}

/** One entry per path: how many checks it took. */
export function scorePaths(checks: readonly number[]) {
	const score = checks.length
		? clampScore(
				checks.reduce((n, t) => n + (t === 1 ? 100 : t === 2 ? 60 : 30), 0) / checks.length
			)
		: 0;
	return { score, clean: checks.length > 0 && checks.every((t) => t === 1), passed: passed(score) };
}
