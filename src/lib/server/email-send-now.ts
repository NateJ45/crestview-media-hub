// What the pull does with a "Send now" ask (docs/REFERENCE.md "Email controls"): run that one
// sender as if it were due. Every other rule holds: the Worker secret, the leader's off switch,
// the person's own setting, the send hours and once-only claims, so nobody gets the same one twice.
import { isControlKey, type ControlKey } from '#lib/email-controls.js';
import { churchTime } from '#lib/push-rules.js';
import { runLaterMail, type LaterEnv } from './later-mail.js';
import type { MailDeps } from './mail.js';
import { runRoundupMail, type RoundupEnv } from './roundup-mail.js';
import { runWeekMail, type WeekMailEnv } from './week-mail.js';

export type SendNowEnv = WeekMailEnv & RoundupEnv & LaterEnv;

const EXPIRES_MS = 24 * 3600_000;
const FROM_HOUR = 9;
const TO_HOUR = 20;

type Runner = (
	db: D1Database,
	env: SendNowEnv,
	now: Date,
	deps: MailDeps,
	force: ControlKey
) => Promise<number>;

const RUNNERS: Partial<Record<ControlKey, Runner>> = {
	wednesday: runWeekMail,
	digest: runRoundupMail,
	dates: runLaterMail
};

export async function runSendNow(
	db: D1Database,
	env: SendNowEnv,
	now = new Date(),
	deps: MailDeps = {}
): Promise<number> {
	let total = 0;
	try {
		const { results } = await db
			.prepare(`SELECT id, kind, at FROM email_send_now WHERE state = 'asked'`)
			.all<{ id: string; kind: string; at: string }>();
		for (const ask of results) {
			const close = (state: 'done' | 'expired') =>
				db
					.prepare(`UPDATE email_send_now SET state = ?, done_at = ? WHERE id = ?`)
					.bind(state, now.toISOString(), ask.id)
					.run();
			const runner = isControlKey(ask.kind) ? RUNNERS[ask.kind] : undefined;
			if (!runner || now.getTime() - Date.parse(ask.at) > EXPIRES_MS) {
				await close('expired');
				continue;
			}
			const { hour } = churchTime(now);
			if (hour < FROM_HOUR || hour >= TO_HOUR) continue;
			const sent = await runner(db, env, now, deps, ask.kind as ControlKey);
			total += sent;
			// A run sends a batch at a time: the ask stays open until one finds nobody left.
			if (sent)
				await db
					.prepare(`UPDATE email_send_now SET sent = sent + ? WHERE id = ?`)
					.bind(sent, ask.id)
					.run();
			else await close('done');
		}
	} catch (e) {
		console.error('[send now] did not run', (e as Error).name);
	}
	return total;
}
