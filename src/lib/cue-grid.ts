// The console tiles and job icons (docs/DESIGN.md "Console feel", "Station tiles"): the pure parts of
// the live page's boards and the order list: how wide a board is, and the icon each kind and job
// carries beside its word. No bindings; tested in cue-grid.spec.ts.
import { liveJobNames } from '#lib/job-names.js';
import type { ComponentProps } from 'svelte';
import type Icon from './components/Icon.svelte';
import type { ItemKind } from './content/order.js';
import type { JobTone } from './team.js';

export type IconName = ComponentProps<typeof Icon>['name'];

export const JOB_NAMES: Record<JobTone, string> = liveJobNames({
	sound: 'Sound',
	pp: 'ProPresenter',
	cam: 'Camera',
	stream: 'Stream',
	photo: 'Photo',
	video: 'Video'
});

/** The icon each job carries beside its name (and colour). */
export const JOB_ICON: Record<JobTone, IconName> = {
	sound: 'mic',
	pp: 'slides',
	cam: 'camera',
	stream: 'live',
	photo: 'image',
	video: 'video'
};

/** The icon each item kind carries beside its word (Music, Reading, Sermon, Spoken). */
export const KIND_ICON: Record<ItemKind, IconName> = {
	song: 'music',
	read: 'doc',
	word: 'cross',
	talk: 'chat',
	media: 'screen'
};

/**
 * The last station of a board, when the row would leave a gap: how many columns it should
 * span so the board is full. `cols` is the columns the board has now.
 */
export function lastSpan(count: number, cols: number): number {
	if (cols <= 1 || count <= 0) return 1;
	const rem = count % cols;
	return rem === 0 ? 1 : cols - rem + 1;
}

/** A service board has one column per two stations, rounded up (2 stations: 1, 4: 2, 5: 3). */
export function boardColumns(stations: number): number {
	return Math.max(1, Math.ceil(stations / 2));
}
