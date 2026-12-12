// Messages that could not go because the connection was down (chat parity, package 3). They wait
// in memory only (never localStorage, never saved offline) and go out in the order they were
// written once the connection is back. Pure, so a spec pins the order.

export interface Waiting {
	/** Counts up as messages are written, so the lowest key is the oldest. */
	key: number;
	/** Held back because the connection was down; false once it has gone or been refused. */
	queued?: boolean;
}

/** The messages waiting to go, oldest first. */
export const waitingToSend = <T extends Waiting>(list: readonly T[]): T[] =>
	list.filter((p) => p.queued).sort((a, b) => a.key - b.key);

export type Sent = 'sent' | 'queued' | 'refused';

/**
 * Send the waiting messages one after another, oldest first. It stops at the first one that has to
 * keep waiting (the connection dropped again), so a later message never overtakes an earlier one.
 * A refused message (the hub said no) does not hold the others back. Returns the keys by outcome.
 */
export async function drainQueue<T extends Waiting>(
	list: readonly T[],
	send: (item: T) => Promise<Sent>
): Promise<{ sent: number[]; refused: number[]; left: number[] }> {
	const todo = waitingToSend(list);
	const out = { sent: [] as number[], refused: [] as number[], left: [] as number[] };
	for (let i = 0; i < todo.length; i++) {
		const r = await send(todo[i]);
		if (r === 'sent') out.sent.push(todo[i].key);
		else if (r === 'refused') out.refused.push(todo[i].key);
		else {
			out.left.push(...todo.slice(i).map((p) => p.key));
			break;
		}
	}
	return out;
}
