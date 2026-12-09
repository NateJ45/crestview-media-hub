// Tells the leaders about a new "Try a Sunday" enquiry: the hub's sender (mail.ts) emails the
// picked team's leads (hub-mail.ts). Runs in the background after the row is stored; whatever
// happens, the enquiry stays on /admin.

import {
	pickJobs,
	setEnquiryNotify,
	type EnquiryJob,
	type SavedEnquiry
} from '#lib/server/enquiries.js';
import { enquiryRecipients, enquiryMail } from '#lib/server/hub-mail.js';
import { hubSends, sendMail, type MailEnv } from '#lib/server/mail.js';
import { publicOrigin, type OriginEnv } from '#lib/server/origin.js';

export type NotifyOutcome = 'sent' | 'failed' | 'skipped';

/** Retries after the first try: a few at most. */
export const RETRY_TRIES = 3;
/** Wait at least this long after the last try (the pull runs every 5 minutes). */
export const RETRY_GAP_MS = 15 * 60_000;
/** Older enquiries are left to a coordinator ("Email not sent" on /admin). */
export const RETRY_WITHIN_MS = 2 * 86_400_000;
/** Rows tried per pull. */
const RETRY_BATCH = 3;

/**
 * Email the leaders, then record 'sent' or 'failed' on the row. Never throws (it runs inside
 * waitUntil). One try here; a 'failed' row is tried again from the 5-minute pull
 * (`retryEnquiryEmails`, at most RETRY_TRIES times), and shows as "Email not sent" on /admin
 * until one goes.
 */
export async function notifyCoordinators(
	db: D1Database,
	env: MailEnv & OriginEnv & { ADMIN_EMAILS?: string },
	saved: SavedEnquiry,
	now = new Date(),
	mailFetch?: typeof fetch
): Promise<NotifyOutcome> {
	// No sender (dev, CI): nothing is sent and nothing is recorded.
	if (!hubSends(env)) return 'skipped';
	let outcome: 'sent' | 'failed' = 'failed';
	// The hub's own sender (docs/REFERENCE.md "Hub mail"): one email to each of the picked team's
	// leads. None sent stays 'failed' ("Email not sent" on /admin) and the pull tries again.
	const to = await enquiryRecipients(db, saved, env.ADMIN_EMAILS);
	let went = 0;
	for (const address of to) {
		const res = await sendMail(env, enquiryMail(saved, address, publicOrigin(env)), {
			fetch: mailFetch
		});
		if (res.ok) went++;
	}
	if (went) outcome = 'sent';
	if (went < to.length)
		console.error(`[enquiry] hub mail for enquiry ${saved.id}: ${went} of ${to.length} sent`);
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
	env: MailEnv & OriginEnv,
	now = new Date(),
	mailFetch?: typeof fetch
): Promise<number> {
	if (!hubSends(env)) return 0;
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
			if ((await notifyCoordinators(db, env, saved, now, mailFetch)) === 'sent') sent++;
		}
	} catch (e) {
		console.error('[enquiry] retry did not run', (e as Error).name);
	}
	return sent;
}
