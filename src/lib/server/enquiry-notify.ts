// Tells the three coordinators about a new "Try a Sunday" enquiry. The hub has no mail
// service: the rota Sheet's script sends the email (contract action notifyEnquiry) to the
// coordinators' Roster addresses, so no address lives in this app. Runs in the background
// after the row is stored; whatever happens, the enquiry stays on /admin.

import {
	ENQUIRY_JOB_WORDS,
	pickJobs,
	sundayWords,
	setEnquiryNotify,
	type EnquiryJob,
	type SavedEnquiry
} from '#lib/server/enquiries.js';
import { callAction, isFake, type SheetEnv } from '#lib/server/sheet.js';

export type NotifyOutcome = 'sent' | 'failed' | 'skipped';

/**
 * Ask the Sheet to email the coordinators, then record 'sent' or 'failed' on the row.
 * Never throws (it runs inside waitUntil). One try here; a 'failed' row is tried again from the
 * 5-minute pull (`retryEnquiryEmails`, at most RETRY_TRIES times), and shows as "Email not
 * sent" on /admin until one goes. With no Sheet connected (fixture mode) nothing is sent and
 * nothing is recorded.
 */
/** Retries after the first try: the script caps these emails per hour, so a few at most. */
export const RETRY_TRIES = 3;
/** Wait at least this long after the last try (the pull runs every 5 minutes). */
export const RETRY_GAP_MS = 15 * 60_000;
/** Older enquiries are left to a coordinator ("Email not sent" on /admin). */
export const RETRY_WITHIN_MS = 2 * 86_400_000;
/** Rows tried per pull. */
const RETRY_BATCH = 3;

export async function notifyCoordinators(
	db: D1Database,
	env: SheetEnv,
	saved: SavedEnquiry,
	call: typeof callAction = callAction,
	now = new Date()
): Promise<NotifyOutcome> {
	if (isFake(env)) return 'skipped';
	let outcome: 'sent' | 'failed' = 'failed';
	try {
		const res = await call(env, {
			action: 'notifyEnquiry',
			by: 'app',
			name: saved.name,
			contact: saved.contact,
			// Contract 1.11: `job` is the first pick in words (what an older script checks),
			// `jobs` all of them, `shadow` the picked Sunday in words, `question` as typed.
			job: ENQUIRY_JOB_WORDS[saved.job],
			jobs: (saved.jobs.length ? saved.jobs : [saved.job]).map((j) => ENQUIRY_JOB_WORDS[j]),
			shadow: saved.sunday ? sundayWords(saved.sunday) : '',
			question: saved.question ?? '',
			when: saved.createdAt
		});
		if (res.ok) outcome = 'sent';
		// The reason only: never the person's name or contact details in the log.
		else console.error(`[enquiry] email not sent for enquiry ${saved.id}: ${res.reason}`);
	} catch (e) {
		console.error(`[enquiry] email not sent for enquiry ${saved.id}: ${(e as Error).name}`);
	}
	try {
		await setEnquiryNotify(db, saved.id, outcome, now);
	} catch (e) {
		console.error(`[enquiry] could not record "${outcome}" on enquiry ${saved.id}`, e);
	}
	return outcome;
}

/**
 * The 5-minute pull: try again for enquiries whose email failed. Only rows marked 'failed'
 * (never 'sent', never one never tried), younger than RETRY_WITHIN_MS, last tried at least
 * RETRY_GAP_MS ago, with fewer than RETRY_TRIES retries. Each try is claimed first by one
 * guarded write (the count goes up only from the number read), so two pulls never email twice
 * for one row. Never throws. Returns how many went.
 */
export async function retryEnquiryEmails(
	db: D1Database,
	env: SheetEnv,
	now = new Date(),
	call: typeof callAction = callAction
): Promise<number> {
	if (isFake(env)) return 0;
	let sent = 0;
	try {
		const { results } = await db
			.prepare(
				`SELECT id, created_at, name, contact, job, jobs, sunday, question, notify_tries FROM enquiries
				 WHERE notify = 'failed' AND notify_tries < ? AND created_at >= ? AND notify_at <= ?
				 ORDER BY created_at LIMIT ?`
			)
			.bind(
				RETRY_TRIES,
				new Date(now.getTime() - RETRY_WITHIN_MS).toISOString(),
				new Date(now.getTime() - RETRY_GAP_MS).toISOString(),
				RETRY_BATCH
			)
			.all<{
				id: number;
				created_at: string;
				name: string;
				contact: string;
				job: string;
				jobs: string | null;
				sunday: string | null;
				question: string | null;
				notify_tries: number;
			}>();
		for (const r of results) {
			// The claim: only one pull moves this row from 'failed' at this count.
			const claim = await db
				.prepare(
					`UPDATE enquiries SET notify_tries = notify_tries + 1, notify_at = ?
					 WHERE id = ? AND notify = 'failed' AND notify_tries = ?`
				)
				.bind(now.toISOString(), r.id, r.notify_tries)
				.run();
			if (!claim.meta.changes) continue;
			const saved: SavedEnquiry = {
				id: r.id,
				createdAt: r.created_at,
				name: r.name,
				contact: r.contact,
				job: r.job as EnquiryJob,
				jobs: pickJobs((r.jobs ?? r.job).split(',')),
				sunday: r.sunday,
				question: r.question
			};
			if ((await notifyCoordinators(db, env, saved, call, now)) === 'sent') sent++;
		}
	} catch (e) {
		console.error('[enquiry] retry did not run', (e as Error).name);
	}
	return sent;
}
