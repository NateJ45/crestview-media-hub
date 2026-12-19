// The pull itself, called only by the realtime Worker's RotaRoom alarm (workers/realtime)
// with the shared NOTIFY_SECRET: after a hub rota write asks for one, and every 5 minutes from the
// cron. Body {force?, who?}. Rewrites the mirror only if a hub rota table moved, or force. Also records
// the day's counts for /admin/report (at most once an hour, see stats.ts) and publishes any
// public page whose planned time has come (page-schedule.ts), makes the Sunday recap on Monday
// morning (recap.ts), and takes the day's backup once
// after 03:00 (backup.ts).
import { cache, env, waitUntil } from 'cloudflare:workers';
import { purgePublic } from '#lib/server/edge-cache.js';
import { json } from '@sveltejs/kit';
import { maybeBackup } from '#lib/server/backup.js';
import { maybeSweepAdults } from '#lib/server/minors.js';
import { runDuePageSchedules } from '#lib/server/page-schedule.js';
import { queuePush } from '#lib/server/push-run.js';
import { arrivalsOn } from '#lib/arrivals.js';
import { maybeRecordDailyStats } from '#lib/server/stats.js';
import { runHubEvents } from '#lib/server/hub-run.js';
import { runPullLines } from '#lib/server/chat-lines.js';
import { runCreativeMail } from '#lib/server/creative-mail.js';
import { runBandMail } from '#lib/server/band-mail.js';
import { runChoirMail } from '#lib/server/choir-mail.js';
import { runFridayMail } from '#lib/server/friday-mail.js';
import { runMonthlyMail } from '#lib/server/monthly-mail.js';
import { runSundayMail } from '#lib/server/sunday-mail.js';
import { runTeamPlaceMail } from '#lib/server/team-place-mail.js';
import { runLaterMail } from '#lib/server/later-mail.js';
import { runPlacesMail } from '#lib/server/places-mail.js';
import { runRoundupMail } from '#lib/server/roundup-mail.js';
import { runOrderMail } from '#lib/server/order-mail.js';
import { runMusicMail } from '#lib/server/music-mail.js';
import { runSendNow } from '#lib/server/email-send-now.js';
import { runWeekMail } from '#lib/server/week-mail.js';
import { runCascades } from '#lib/server/cover-cascade.js';
import { retryEnquiryEmails } from '#lib/server/enquiry-notify.js';
import { refreshVerseCache } from '#lib/server/bible-api.js';
import { faithRefsFor } from '#lib/server/faith.js';
import { refreshPlanningCenter } from '#lib/server/planning-center.js';
import { getVerses } from '#lib/server/daily-verse.js';
import { verseFor } from '#lib/daily-verse.js';
import { todayIso } from '#lib/server/db.js';
import { runRoutines } from '#lib/server/todos.js';
import { runHousekeeping } from '#lib/server/av-housekeeping.js';
import { runShootReminders } from '#lib/server/shoot-reminders.js';
import { indexAfterPull } from '#lib/server/search/pull.js';
import { maybePullStream } from '#lib/server/stream-report.js';
import { maybeGenerateRecap } from '#lib/server/recap.js';
import { sundayShelved } from '#lib/sunday-shelf.js';
import { refreshSubsplash } from '#lib/server/subsplash.js';
import { bearerMatches, refreshMirror } from '#lib/server/sync.js';
import type { RequestHandler } from './$types';

export const prerender = false;

async function refreshTodaysVerses(): Promise<void> {
	const list = await getVerses(env.DB);
	const now = new Date();
	const refs = [now, new Date(now.getTime() + 24 * 60 * 60 * 1000)].map(
		(d) => verseFor(list, todayIso(d)).ref
	);
	// The faith pages' Scripture (docs/CHAT-NEXT-PLAN.md section 6): the week's catechism proofs,
	// the Daily Office lessons and M'Cheyne's chapters (only while someone opted in), the
	// anniversary blessings. Today's first, at most 16 a pull; the cache keeps each for 30 days.
	const faith = await faithRefsFor(env.DB, [
		todayIso(now),
		todayIso(new Date(now.getTime() + 864e5))
	]);
	await refreshVerseCache(env.DB, env.BIBLE_API_KEY, [...refs, ...faith.slice(0, 16)], { now });
}

export const POST: RequestHandler = async ({ request }) => {
	if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
		return new Response('Unauthorized', { status: 401 });
	}
	// The caller is verified, so the daily counts for /admin/report can be kept here. Every pull
	// asks, but maybeRecordDailyStats writes at most once an hour and never throws. Planned page
	// publishes ride the same 5-minute beat; runDuePageSchedules never throws either.
	const record = () => {
		waitUntil(maybeRecordDailyStats(env.DB, new Date(), { arrivals: arrivalsOn(env) }));
		// End the under-18 markers of anyone who has turned 18 (never throws).
		waitUntil(maybeSweepAdults(env.DB));
		// Monday morning only: yesterday's Sunday recap, once (never throws).
		// Not while the recap is shelved (sunday-shelf.ts).
		if (!sundayShelved('recap')) waitUntil(maybeGenerateRecap(env.DB));
		// Stream numbers from any source whose secrets are set; off otherwise (never throws).
		waitUntil(maybePullStream(env.DB, env));
		// A planned publish clears the edge copy of the public pages (edge-cache.ts).
		waitUntil(
			runDuePageSchedules(env.DB, new Date(), env.ADMIN_EMAILS).then((r) =>
				r.published > 0 ? purgePublic(cache) : false
			)
		);
		// Routine to-dos that come due in the next few days (never throws, once per period).
		waitUntil(runRoutines(env.DB, todayIso()));
		// The rota's Monday jobs, once on a Monday (never throws).
		waitUntil(runHousekeeping(env.DB));
		// A failed enquiry email to the coordinators, tried again a few times (never throws).
		waitUntil(retryEnquiryEmails(env.DB, env));
		// Creative emails: the shoot-week email and leader alerts (CREATIVE_EMAILS on only; never
		// throws, once each).
		waitUntil(runCreativeMail(env.DB, env));
		// Worship band emails (hub setting bandRota AND BAND_EMAILS on only): the week, the Friday
		// nudge and leader alerts, then a phone notice for an unanswered seat. Never throws.
		waitUntil(runBandMail(env.DB, env).then((n) => (n > 0 ? queuePush() : undefined)));
		// Choir emails (same two switches as the band's): welcome, This Sunday, the month. Emails only,
		// never a phone notice. Never throws.
		waitUntil(runChoirMail(env.DB, env));
		// The Friday reminder from the hub (MAIL_FRIDAY on only; never throws, once each).
		waitUntil(runFridayMail(env.DB, env));
		// The monthly update from the hub (MAIL_FRIDAY on and its email switched on; once each a month).
		waitUntil(runMonthlyMail(env.DB, env));
		// Rota change and cover emails (MAIL_ROTA, MAIL_COVER on only; never throws, once each).
		waitUntil(runSundayMail(env.DB, env));
		// Someone put on a date in a team added in the hub, and two days before it (MAIL_ROTA on AND a
		// leader's switch on the Emails page, off until they turn it on). Never throws, once each.
		waitUntil(runTeamPlaceMail(env.DB, env));
		// The Wednesday, special-service and standby emails (their switches on only).
		waitUntil(runWeekMail(env.DB, env));
		waitUntil(runRoundupMail(env.DB, env));
		// The order of service: only what a worship leader's press of Send stored (order-sends.ts);
		// nothing here starts a send. No sender or MAIL_ORDER off: the press waits. Never throws.
		waitUntil(runOrderMail(env.DB, env));
		// The music, the same way: only what a press of "Send the music" stored (music-sends.ts).
		waitUntil(runMusicMail(env.DB, env));
		waitUntil(runPlacesMail(env.DB, env));
		waitUntil(runLaterMail(env.DB, env));
		waitUntil(runSendNow(env.DB, env));
		// The daily verse in the NIV (BIBLE_API_KEY set only): today's and tomorrow's, at most
		// once an hour. Never throws; unset key = no request.
		if (env.BIBLE_API_KEY) waitUntil(refreshTodaysVerses());
		// Planning Center plans into the worship order (off unless switched on and both PCO_*
		// secrets are set): at most every 10 minutes. Never throws; unset token = no request.
		if (env.PCO_APP_ID && env.PCO_SECRET) waitUntil(refreshPlanningCenter(env.DB, env));
		// Outside services (Setup, "Outside services"; each off until switched on and its secrets
		// set): their producers store short events for the chat to turn into lines. Never throws.
		waitUntil(runHubEvents(env.DB, env as unknown as Record<string, unknown>));
		// Build C: chat's Hub lines from the pull (#devotions, upkeep due, a stalled Sheet) and its
		// own runs (scheduled send, workflows, outside events into rooms, meet someone). Off unless
		// chat and "Rooms that make themselves" are on. Never throws.
		waitUntil(runPullLines(env.DB, env));
		// Notifications to phones (off unless switched on): after the sync, so a change it just
		// noticed goes now. Never throws.
		queuePush();
		// The lead-up to a shoot (a few days out, prepare, go, back up, upload, kit): each step once
		// per person, then to phones when push is on. Never throws.
		waitUntil(runShootReminders(env.DB).then((n) => (n > 0 ? queuePush() : undefined)));
		// Subsplash sermons and live times for /watch (keys and Hub setting both on): at most
		// every 15 minutes. Never throws; off makes no request.
		waitUntil(refreshSubsplash(env.DB, env));
	};
	try {
		const body = (await request.json().catch(() => ({}))) as { force?: unknown; who?: unknown };
		const who = typeof body.who === 'string' ? body.who.slice(0, 40) : 'cron';
		const result = await refreshMirror(env, { force: body.force === true, who });
		// A new rota copy may move the public "This Sunday" card: clear the edge copy.
		if (result.changed) waitUntil(purgePublic(cache));
		// "Ask in turn" moves on after the fresh copy, so a job just filled in the Sheet ends its
		// cascade instead of asking someone else. Never throws; off unless the hub setting is on.
		// The new asks reach phones through record()'s queuePush below.
		await runCascades(env.DB);
		record();
		// The search index follows the new copy (and the day) here; never throws.
		await indexAfterPull(env);
		// Awaited, not waitUntil (which is cut off after 30 s): the caller is the realtime room's
		// alarm, which has minutes, and the sync above is already written. It never throws.
		await maybeBackup(env.DB, env.MEDIA);
		return json(result);
	} catch (e) {
		record(); // the rota copy in D1 is still the last good one

		console.error('cron pull failed', e);
		await maybeBackup(env.DB, env.MEDIA); // a Sheet outage must not stop the backup
		return json({ error: (e as Error).name, message: (e as Error).message }, { status: 502 });
	}
};
