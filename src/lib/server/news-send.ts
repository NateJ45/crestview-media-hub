// "Send to the team" for Team news (docs/REFERENCE.md "Team news and email words"). A leader's
// tick when publishing, or the button on a live post that was never sent, writes ONE row in
// `news_sends` (guarded: a post is sent at most once, later edits and republishes never resend).
// The row is the whole decision: the 5-minute pull emails the people the post is for (roundup-mail.ts,
// through `sendToMember`, so each person's setting, quiet hours, the daily cap and the once-only
// claim in `member_mail` all apply) and For you carries the post as a phone notification
// (kind `news-push`). Counts only here: never a name, an address or the words of a post.
import { audit } from './db.js';

/** A send still tells phones for this long; after that the post is an ordinary news item again. */
export const PUSH_DAYS = 3;
/** The pull looks for people still to email for this long after a send. */
export const EMAIL_DAYS = 7;
/** At most this many emails go in one pull; the rest wait for the next one. */
export const BATCH = 25;

export interface NewsSend {
	slug: string;
	by: string;
	at: string;
	push: boolean;
	recipients: number;
	done: boolean;
}

interface Row {
	slug: string;
	by_person: string;
	at: string;
	push: number;
	recipients: number;
	done_at: string | null;
}

const toSend = (r: Row): NewsSend => ({
	slug: r.slug,
	by: r.by_person,
	at: r.at,
	push: !!r.push,
	recipients: r.recipients,
	done: !!r.done_at
});

export async function newsSendOf(db: D1Database, slug: string): Promise<NewsSend | null> {
	const r = await db
		.prepare(`SELECT slug, by_person, at, push, recipients, done_at FROM news_sends WHERE slug = ?`)
		.bind(slug)
		.first<Row>();
	return r ? toSend(r) : null;
}

/**
 * Marks a post as sent to the team. One guarded insert: false when it was already sent, so a
 * second press, a republish or a race changes nothing. `recipients` is the audience size at the
 * moment, a count only.
 */
export async function markNewsSent(
	db: D1Database,
	i: { slug: string; by: string; recipients: number; push?: boolean },
	now = new Date()
): Promise<boolean> {
	const r = await db
		.prepare(
			`INSERT OR IGNORE INTO news_sends (slug, by_person, at, push, recipients) VALUES (?, ?, ?, ?, ?)`
		)
		.bind(i.slug, i.by, now.toISOString(), i.push === false ? 0 : 1, Math.max(0, i.recipients))
		.run();
	if (!r.meta.changes) return false;
	await audit(db, i.by, 'news:send', {
		slug: i.slug,
		recipients: i.recipients,
		push: i.push !== false
	}).catch(() => {});
	return true;
}

/** Sends the pull still has people to email for: recent and not finished. */
export async function pendingNewsSends(db: D1Database, now: Date): Promise<NewsSend[]> {
	const from = new Date(now.getTime() - EMAIL_DAYS * 86_400_000).toISOString();
	const { results } = await db
		.prepare(
			`SELECT slug, by_person, at, push, recipients, done_at FROM news_sends
			 WHERE done_at IS NULL AND at >= ? ORDER BY at`
		)
		.bind(from)
		.all<Row>();
	return results.map(toSend);
}

/** A full pass left nobody to email: the send is finished. */
export async function finishNewsSend(db: D1Database, slug: string, now: Date): Promise<void> {
	await db
		.prepare(`UPDATE news_sends SET done_at = ? WHERE slug = ? AND done_at IS NULL`)
		.bind(now.toISOString(), slug)
		.run();
}

/** How many emails went out for a post (a count; the rows hold person keys, never addresses). */
export async function emailedCount(db: D1Database, slug: string): Promise<number> {
	const r = await db
		.prepare(
			`SELECT COUNT(*) AS n FROM member_mail WHERE kind IN ('news', 'news-test') AND ref = ? AND state = 'sent'`
		)
		.bind(slug)
		.first<{ n: number }>();
	return r?.n ?? 0;
}

/** Slugs sent with the phone tick in the last few days: the ones For you pushes. */
export async function recentPushSlugs(db: D1Database, now: Date): Promise<Set<string>> {
	const from = new Date(now.getTime() - PUSH_DAYS * 86_400_000).toISOString();
	const { results } = await db
		.prepare(`SELECT slug FROM news_sends WHERE push = 1 AND at >= ?`)
		.bind(from)
		.all<{ slug: string }>();
	return new Set(results.map((r) => r.slug));
}
