// `sendPush` after the response: for the 5-minute pull and the server actions that create a
// notice. Never blocks the action and never throws. Not for public endpoints.
import { env, waitUntil } from 'cloudflare:workers';
import { sendPush } from './push.js';

export function queuePush(people?: readonly string[]): void {
	waitUntil(sendPush({ db: env.DB, env }, { people }));
}

/** How long a notice waits for an Undo: a little longer than the message that offers it stays up. */
const UNDO_WAIT = 12_000;

/** The same, once an Undo can no longer come: what was taken back by then is not sent. */
export function queuePushAfterUndo(people: readonly string[]): void {
	waitUntil(
		new Promise((go) => setTimeout(go, UNDO_WAIT)).then(() =>
			sendPush({ db: env.DB, env }, { people })
		)
	);
}
