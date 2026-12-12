// "Stream not working?" under the Watch player: the three things a viewer can say, and when
// they may say it. Pure: the block and the server share it.
import { serviceStatus, type ServiceLike } from './service-status.js';

/** The player and the question show from this many minutes before a service. */
export const STREAM_OPEN_BEFORE = 45;

export const STREAM_PROBLEMS = [
	{ id: 'picture', label: 'No picture', line: 'no picture' },
	{ id: 'sound', label: 'No sound', line: 'no sound' },
	{ id: 'stops', label: 'It keeps stopping', line: 'the stream keeps stopping' }
] as const;

export type StreamProblemId = (typeof STREAM_PROBLEMS)[number]['id'];

/** On while a service is on air, or about to be. */
export function inStreamWindow(
	now: Date,
	day: { isoDate: string; services: ServiceLike[] }
): boolean {
	const s = serviceStatus(now, day);
	return s.state === 'live' || (s.state === 'next' && s.minutes <= STREAM_OPEN_BEFORE);
}
