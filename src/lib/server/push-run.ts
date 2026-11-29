// `sendPush` after the response: for the 5-minute pull and the server actions that create a
// notice. Never blocks the action and never throws. Not for public endpoints.
import { env, waitUntil } from 'cloudflare:workers';
import { sendPush } from './push.js';

export function queuePush(people?: readonly string[]): void {
	waitUntil(sendPush({ db: env.DB, env }, { people }));
}
