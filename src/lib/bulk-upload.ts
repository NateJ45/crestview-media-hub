// The pure side of the bulk upload queue in the media library: which files are taken, the
// words each line shows, and the summary read out to screen readers. The queue itself (one
// file at a time, a failure never stops the rest) is BulkUpload.svelte.

export type QueueState = 'waiting' | 'uploading' | 'done' | 'failed';

export interface QueueItem {
	key: number;
	name: string;
	size: number;
	state: QueueState;
	/** Words for a failed item ("Too big: 20 MB is the limit"). */
	message: string;
	/** The new item's id once saved (links to its page). */
	id?: string;
	/** "From which shoot?" when it was picked; '' or absent = not from a shoot. */
	shootId?: string;
}

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const BULK_VIDEO_BYTES = 20_000_000;

/** A problem in words for a file the library will not take, or '' when it can be queued. */
export function checkFile(f: { name: string; type: string; size: number }): string {
	if (f.type === 'video/mp4') {
		return f.size > BULK_VIDEO_BYTES ? 'Too big: 20 MB is the limit' : '';
	}
	if (IMAGE_TYPES.includes(f.type)) return '';
	if (f.type.startsWith('video/')) return 'Use an MP4 video (H.264)';
	return 'Use a JPEG, PNG or WebP picture, or an MP4 video';
}

/** Turn picked files into queue lines; files with a problem go in already failed. */
export function makeQueue(
	files: { name: string; type: string; size: number }[],
	from = 0
): QueueItem[] {
	return files.map((f, i) => {
		const message = checkFile(f);
		return {
			key: from + i,
			name: f.name,
			size: f.size,
			state: message ? 'failed' : 'waiting',
			message
		};
	});
}

/** "Uploading 3 of 12" while something is left, else the final tally. */
export function queueStatus(items: QueueItem[]): string {
	const total = items.length;
	if (!total) return '';
	const done = items.filter((i) => i.state === 'done').length;
	const failed = items.filter((i) => i.state === 'failed').length;
	const waiting = items.filter((i) => i.state === 'waiting' || i.state === 'uploading').length;
	if (waiting) {
		return `Uploading ${Math.min(total, done + failed + 1)} of ${total}`;
	}
	if (!failed) return done === 1 ? 'Done: 1 added' : `Done: ${done} added`;
	return `Finished: ${done} added, ${failed} did not go in`;
}

export function stateWords(i: QueueItem): string {
	if (i.state === 'waiting') return 'Waiting';
	if (i.state === 'uploading') return 'Uploading';
	if (i.state === 'done') return 'Done';
	return i.message || 'It did not save';
}

/** True while the person should be asked before leaving (something still to send). */
export const queueBusy = (items: QueueItem[]) =>
	items.some((i) => i.state === 'waiting' || i.state === 'uploading');
