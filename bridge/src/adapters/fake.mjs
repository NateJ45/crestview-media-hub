// Fake mode (`node bridge.mjs --fake`, and the tests): a pretend Sunday with no gear at all. OBS
// starts and stops a stream, ProPresenter steps through a few presentation titles, the desk
// recalls a scene. Placeholder titles only. Lets the hub's lamps, the live offer and the recap be
// tried end to end before anything is plugged in.
import { obsEvent, obsStatus, ppStatus, x32Status } from '../messages.mjs';

export const FAKE_TITLES = ['Welcome', 'Song of praise', 'Reading', 'Sermon', 'Closing song'];

/** The fake script as a list of steps, each one or more messages (pure, for the tests). */
export function fakeScript() {
	const steps = [
		[
			obsStatus({ connected: true, streaming: false, recording: false, dropped: 0 }),
			ppStatus({ connected: true, presentation: '' }),
			x32Status({ connected: true, scene: 'Sunday morning', pastorMic: 'muted' })
		],
		[
			obsEvent('stream-start'),
			obsStatus({ connected: true, streaming: true, recording: true, dropped: 0 })
		],
		[x32Status({ connected: true, scene: 'Sunday morning', pastorMic: 'on' })]
	];
	for (const t of FAKE_TITLES) steps.push([ppStatus({ connected: true, presentation: t })]);
	steps.push(
		[
			obsEvent('drop', 12),
			obsStatus({ connected: true, streaming: true, recording: true, dropped: 12 })
		],
		[
			obsEvent('stream-stop'),
			obsStatus({ connected: true, streaming: false, recording: false, dropped: 0 })
		]
	);
	return steps;
}

export class FakeBooth {
	/** @param {{ report: (m: object) => void, event: (m: object) => void, stepMs?: number }} o */
	constructor({ report, event, stepMs = 20_000 }) {
		this.report = report;
		this.event = event;
		this.stepMs = stepMs;
	}

	start() {
		const steps = fakeScript();
		let i = 0;
		const play = () => {
			for (const m of steps[i % steps.length])
				(m.type === 'obs.event' ? this.event : this.report)(m);
			i++;
		};
		play();
		this.timer = setInterval(play, this.stepMs);
	}

	stop() {
		clearInterval(this.timer);
	}
}
