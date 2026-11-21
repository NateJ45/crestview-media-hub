// Tells the three coordinators about a new "Try a Sunday" enquiry. The hub has no mail
// service: the rota Sheet's script sends the email (contract action notifyEnquiry) to the
// coordinators' Roster addresses, so no address lives in this app. Runs in the background
// after the row is stored; whatever happens, the enquiry stays on /admin.

import { ENQUIRY_JOB_WORDS, setEnquiryNotify, type SavedEnquiry } from '#lib/server/enquiries.js';
import { callAction, isFake, type SheetEnv } from '#lib/server/sheet.js';

export type NotifyOutcome = 'sent' | 'failed' | 'skipped';

/**
 * Ask the Sheet to email the coordinators, then record 'sent' or 'failed' on the row.
 * Never throws (it runs inside waitUntil). One try, no retry: the script caps these emails
 * per hour, and a failed one shows as "Email not sent" on /admin. With no Sheet connected
 * (fixture mode) nothing is sent and nothing is recorded.
 */
export async function notifyCoordinators(
	db: D1Database,
	env: SheetEnv,
	saved: SavedEnquiry,
	call: typeof callAction = callAction
): Promise<NotifyOutcome> {
	if (isFake(env)) return 'skipped';
	let outcome: 'sent' | 'failed' = 'failed';
	try {
		const res = await call(env, {
			action: 'notifyEnquiry',
			by: 'app',
			name: saved.name,
			contact: saved.contact,
			job: ENQUIRY_JOB_WORDS[saved.job],
			when: saved.createdAt
		});
		if (res.ok) outcome = 'sent';
		// The reason only: never the person's name or contact details in the log.
		else console.error(`[enquiry] email not sent for enquiry ${saved.id}: ${res.reason}`);
	} catch (e) {
		console.error(`[enquiry] email not sent for enquiry ${saved.id}: ${(e as Error).name}`);
	}
	try {
		await setEnquiryNotify(db, saved.id, outcome);
	} catch (e) {
		console.error(`[enquiry] could not record "${outcome}" on enquiry ${saved.id}`, e);
	}
	return outcome;
}
