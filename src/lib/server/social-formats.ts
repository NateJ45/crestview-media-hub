// The format library's actions in D1 (docs/REFERENCE.md "Social desk"). Kept out of server/social.ts on
// purpose: "Plan one this week" adds an Idea card through addPost and then sets its format_key
// with one small guarded UPDATE; "Ask for a shoot" makes a shoot through createShoot with the
// brief prefilled from the format's shot list. The person on every write is the caller's rota
// name, never a form field. Nothing here posts, emails or deletes.
import { audit } from './db.js';
import { addPost, type PostWrite } from './social.js';
import { createShoot, type ShootWrite } from './shoots.js';
import { formatDef, isFormat } from '#lib/social.js';
import { shotsBrief, shootKindFor } from '#lib/social-formats.js';
import type { LibraryFormat } from '#lib/social-lists.js';

/** Sets the card's format_key once, only on a live card that has none yet. */
export async function setFormatKey(
	db: D1Database,
	postId: string,
	formatId: string,
	by: string
): Promise<boolean> {
	const r = await db
		.prepare(
			`UPDATE social_posts SET format_key = ? WHERE id = ? AND archived_at IS NULL AND format_key IS NULL`
		)
		.bind(formatId, postId)
		.run();
	const ok = (r.meta?.changes ?? 0) > 0;
	if (ok) await audit(db, by, 'social.format-key', { id: postId, format: formatId });
	return ok;
}

/** "Plan one this week": an Idea card of the format's board kind, titled for the format. */
export async function planFromFormat(
	db: D1Database,
	week: string,
	format: LibraryFormat,
	by: string,
	now = new Date()
): Promise<PostWrite> {
	const r = await addPost(
		db,
		week,
		{
			title: format.title,
			format: isFormat(format.fits) ? format.fits : 'other',
			platform: 'both'
		},
		by,
		now
	);
	if (!r.ok) return r;
	await setFormatKey(db, r.post.id, format.id, by);
	return { ok: true, post: { ...r.post, formatKey: format.id } };
}

export interface ShootAsk {
	date: string;
	start: string;
	endTime: string;
	place: string;
	kind: string;
	needs: string;
}

/** "Ask for a shoot": a shoot whose brief is the format's recipe and shot list. */
export async function shootFromFormat(
	db: D1Database,
	format: LibraryFormat,
	ask: Partial<ShootAsk>,
	by: string,
	now = new Date()
): Promise<ShootWrite> {
	const r = await createShoot(
		db,
		{
			title: `${format.title} (${formatDef(format.fits).label})`,
			date: ask.date,
			start: ask.start,
			endTime: ask.endTime,
			place: ask.place,
			kind: ask.kind || shootKindFor(format.fits),
			needs: ask.needs || '1',
			brief: shotsBrief(format)
		},
		by,
		now
	);
	if (r.ok) await audit(db, by, 'social.shoot-ask', { id: r.shoot.id, format: format.id });
	return r;
}
