// POST /api/links: the builder the Apps Script will call for future emails
// (docs/sheet-contract.md, "links"). Signed like /api/hook. Reads D1, never writes.
import { getService, todayIso } from './db.js';
import { KINDS, isKind, linksFor, onTeamWithoutJob, type GoEnv, type GoKind } from './go-links.js';
import { verify, type SheetEnv } from './sheet.js';
import { jobsOf } from '#lib/team.js';

export const MAX_LINKS = 100;
const MAX_BODY = 60_000;

export type LinksEnv = GoEnv & SheetEnv & { DB: D1Database };

export interface LinksAnswer {
	person: string;
	service: string;
	urls: Partial<Record<GoKind, string>>;
}

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
	});

/**
 * Body: { ts, payload, sig } where payload is the JSON string
 * {"links":[{"person","service"}],"kinds":["confirm",...]} and sig is the contract's HMAC
 * with SHEET_SECRET. Application/json only. The caller is verified before any D1 read.
 */
export async function handleLinks(
	env: LinksEnv,
	request: Request,
	now = Date.now()
): Promise<Response> {
	if (!env.LINK_SECRET) return json({ ok: false, reason: 'not_switched_on' }, 404);
	if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
		return json({ ok: false, reason: 'content_type' }, 415);
	}
	const text = await request.text();
	if (text.length > MAX_BODY) return json({ ok: false, reason: 'too_large' }, 413);
	let msg: unknown;
	try {
		msg = JSON.parse(text);
	} catch {
		return json({ ok: false, reason: 'malformed' }, 400);
	}
	const v = await verify(env.SHEET_SECRET, msg, now);
	if (!v.ok) {
		// Logged, not audited: anyone can hit this URL.
		console.warn('links refused', v.reason);
		return json({ ok: false, reason: v.reason }, 401);
	}
	const p = v.payload as { links?: unknown; kinds?: unknown } | null;
	if (!p || !Array.isArray(p.links) || !Array.isArray(p.kinds)) {
		return json({ ok: false, reason: 'malformed' }, 400);
	}
	if (p.links.length > MAX_LINKS) return json({ ok: false, reason: 'too_many' }, 413);
	const kinds = [...new Set(p.kinds)].filter(isKind);
	if (!kinds.length || kinds.length !== new Set(p.kinds).size) {
		return json({ ok: false, reason: 'bad_kinds', allowed: KINDS }, 400);
	}

	const today = todayIso(new Date(now));
	const rows = new Map<string, Awaited<ReturnType<typeof getService>>>();
	const links: LinksAnswer[] = [];
	for (const raw of p.links) {
		const e = raw as { person?: unknown; service?: unknown } | null;
		if (typeof e?.person !== 'string' || typeof e?.service !== 'string') {
			return json({ ok: false, reason: 'malformed' }, 400);
		}
		const { person, service: id } = e;
		if (!rows.has(id)) rows.set(id, await getService(env.DB, id));
		const row = rows.get(id);
		let allowed: GoKind[] = [];
		if (row && row.date >= today) {
			if (jobsOf(row, person).length) allowed = kinds;
			else if (onTeamWithoutJob(row, person)) allowed = kinds.filter((k) => k === 'sunday');
		}
		const urls = allowed.length ? await linksFor(env, person, id, allowed, now, request.url) : {};
		links.push({ person, service: id, urls });
	}
	return json({ ok: true, links });
}
