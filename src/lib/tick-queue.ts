// The phone's queue of checklist ticks not yet saved (offline, or a failed send). Kept in
// localStorage so it survives the page closing; sent to /my/checklist/ticks when online.
// Only the latest change per step is kept: ticking then unticking offline sends one untick.

export interface QueuedTick {
	serviceId: string;
	step: string;
	ticked: boolean;
	at: string;
}

export const QUEUE_KEY = 'cv-tick-queue';

const same = (a: QueuedTick, b: QueuedTick) => a.serviceId === b.serviceId && a.step === b.step;

/** Add a change, replacing any older one for the same step. */
export function enqueue(queue: QueuedTick[], op: QueuedTick): QueuedTick[] {
	return [...queue.filter((q) => !same(q, op)), op];
}

/** Drop the sent changes, unless the same step changed again while they were in flight. */
export function removeSent(queue: QueuedTick[], sent: QueuedTick[]): QueuedTick[] {
	return queue.filter((q) => !sent.some((s) => same(s, q) && s.at === q.at));
}

/**
 * A send the hub turned down for good (signed out, not your Sunday, bad data): the queued
 * ticks are dropped and the boxes go back to what the server says. Offline, timeouts, rate
 * limits and server errors are not refusals: those ticks wait and are sent again.
 */
export function refusedStatus(status: number): boolean {
	return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

/** The ticked state of one step: a queued change wins over what the server said. */
export function tickedNow(
	queue: QueuedTick[],
	serviceId: string,
	step: string,
	server: boolean
): boolean {
	const q = queue.find((x) => x.serviceId === serviceId && x.step === step);
	return q ? q.ticked : server;
}

/** Read the queue, tolerating private mode and junk. */
export function loadQueue(storage: Pick<Storage, 'getItem'> | undefined): QueuedTick[] {
	try {
		const raw = JSON.parse(storage?.getItem(QUEUE_KEY) ?? '[]');
		return Array.isArray(raw)
			? raw.filter(
					(q): q is QueuedTick =>
						q &&
						typeof q.serviceId === 'string' &&
						typeof q.step === 'string' &&
						typeof q.ticked === 'boolean' &&
						typeof q.at === 'string'
				)
			: [];
	} catch {
		return [];
	}
}

export function saveQueue(storage: Pick<Storage, 'setItem'> | undefined, queue: QueuedTick[]) {
	try {
		storage?.setItem(QUEUE_KEY, JSON.stringify(queue));
	} catch {
		/* private mode: the queue lives only as long as the page */
	}
}
