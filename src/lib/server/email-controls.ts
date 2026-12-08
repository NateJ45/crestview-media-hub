// The stored side of the leaders' email controls (docs/REFERENCE.md "Email controls"): on/off, day
// and hour, the published words and picture, and "Send now" with its cooldown. Capability checks are
// the routes' job (`emails.manage`).
import {
	EMAIL_CONTROLS,
	controlOf,
	isControlKey,
	readWords,
	settingOf,
	type ControlKey,
	type Setting,
	type Words
} from '#lib/email-controls.js';
import { EMAIL_TEMPLATE_KIND } from '#lib/email-templates.js';
import { readShare, SHARE_SLUG, type ShareWords } from '#lib/email-share.js';
import { getPublished } from './documents.js';
import type { ShareBlock } from './email-kit.js';

export const COOLDOWN_HOURS = 12;

type Stored = { kind: string; enabled: number; day: number | null; hour: number | null };

export type Controls = Record<ControlKey, Setting>;

export async function readControls(db: D1Database): Promise<Controls> {
	const { results } = await db
		.prepare(`SELECT kind, enabled, day, hour FROM email_controls`)
		.all<Stored>();
	const stored = new Map(results.map((r) => [r.kind, r]));
	return Object.fromEntries(
		Object.keys(EMAIL_CONTROLS).map((k) => [k, settingOf(k as ControlKey, stored.get(k))])
	) as Controls;
}

export async function saveControl(
	db: D1Database,
	key: ControlKey,
	s: Setting,
	now = new Date()
): Promise<void> {
	const scheduled = !!controlOf(key).schedule;
	await db
		.prepare(
			`INSERT INTO email_controls (kind, enabled, day, hour, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)
			 ON CONFLICT (kind) DO UPDATE SET enabled = ?2, day = ?3, hour = ?4, updated_at = ?5`
		)
		.bind(
			key,
			s.enabled ? 1 : 0,
			scheduled ? s.day : null,
			scheduled ? s.hour : null,
			now.toISOString()
		)
		.run();
}

/** The published words and picture for a kind, or null when nobody has published any. Never throws:
 *  a problem means the built-in words. */
export async function publishedWords(db: D1Database, key: ControlKey): Promise<Words | null> {
	if (!controlOf(key).words) return null;
	try {
		const live = await getPublished(db, EMAIL_TEMPLATE_KIND, key);
		return live ? readWords(key, live.meta) : null;
	} catch (e) {
		console.error('[mail] words not read', (e as Error).name);
		return null;
	}
}

/** The invite band's words as saved, or the built-in ones. Never throws. */
export async function shareWords(db: D1Database): Promise<ShareWords> {
	try {
		const live = await getPublished(db, EMAIL_TEMPLATE_KIND, SHARE_SLUG);
		return readShare(live?.meta);
	} catch (e) {
		console.error('[mail] invite words not read', (e as Error).name);
		return readShare(null);
	}
}

/** The invite band for a team email, or null when leaders have it off. */
export async function publishedShare(db: D1Database): Promise<ShareBlock | null> {
	const { on, ...block } = await shareWords(db);
	return on ? block : null;
}

export interface SendNowState {
	/** An ask the pull has not finished yet. */
	waiting: boolean;
	/** When the button works again, or null when it works now. */
	again: string | null;
}

const cutoff = (now: Date) => new Date(now.getTime() - COOLDOWN_HOURS * 3600_000).toISOString();

export async function sendNowState(
	db: D1Database,
	key: ControlKey,
	now = new Date()
): Promise<SendNowState> {
	const last = await db
		.prepare(`SELECT at, state FROM email_send_now WHERE kind = ? ORDER BY at DESC LIMIT 1`)
		.bind(key)
		.first<{ at: string; state: string }>();
	if (!last || last.at <= cutoff(now)) return { waiting: false, again: null };
	return {
		waiting: last.state === 'asked',
		again: new Date(Date.parse(last.at) + COOLDOWN_HOURS * 3600_000).toISOString()
	};
}

/** Records one ask, unless there was one in the last 12 hours: one guarded insert, so two presses
 *  at once make one. Returns its id, or null. */
export async function askSendNow(
	db: D1Database,
	key: ControlKey,
	now = new Date()
): Promise<string | null> {
	if (!isControlKey(key) || !controlOf(key).sendNow) return null;
	const id = crypto.randomUUID();
	const r = await db
		.prepare(
			`INSERT INTO email_send_now (id, kind, at)
			 SELECT ?1, ?2, ?3
			 WHERE NOT EXISTS (SELECT 1 FROM email_send_now WHERE kind = ?2 AND at > ?4)`
		)
		.bind(id, key, now.toISOString(), cutoff(now))
		.run();
	return r.meta.changes ? id : null;
}
