// POST /api/mail-prefs: the Sheet's script asks, before it emails someone, whether they stopped that
// kind of email and what their signed stop link is (docs/sheet-contract.md, "Email choices").
// Signed like /api/links. Reads only, and nothing before the signature checks out.
import { isEmailSetting } from '#lib/email-settings.js';
import { stopKey, stopLink, stoppedFor } from './mail-optout.js';
import { publicOrigin } from './origin.js';
import { verify, type SheetEnv } from './sheet.js';

const MAX_PEOPLE = 100;
const MAX_BODY = 20_000;

type Env = SheetEnv & {
	DB: D1Database;
	LINK_SECRET?: string;
	PUBLIC_ORIGIN?: string;
};

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
	});

/** payload: {"setting":"week","people":["<rota name or address>"]}. */
export async function handleMailPrefs(
	env: Env,
	request: Request,
	now = Date.now()
): Promise<Response> {
	if (!env.LINK_SECRET) return json({ ok: false, reason: 'not_switched_on' }, 404);
	if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json'))
		return json({ ok: false, reason: 'content_type' }, 415);
	const text = await request.text();
	if (text.length > MAX_BODY) return json({ ok: false, reason: 'too_large' }, 413);
	let msg: unknown;
	try {
		msg = JSON.parse(text);
	} catch {
		return json({ ok: false, reason: 'malformed' }, 400);
	}
	const v = await verify(env.SHEET_SECRET, msg, now);
	if (!v.ok) return json({ ok: false, reason: v.reason }, 401);
	const p = v.payload as { setting?: unknown; people?: unknown } | null;
	if (!p || !isEmailSetting(p.setting) || !Array.isArray(p.people))
		return json({ ok: false, reason: 'malformed' }, 400);
	if (p.people.length > MAX_PEOPLE || p.people.some((x) => typeof x !== 'string'))
		return json({ ok: false, reason: 'malformed' }, 400);
	const origin = publicOrigin(env, new URL(request.url));
	const stopped = await stoppedFor(env.DB, p.setting);
	const people = [];
	for (const person of p.people as string[]) {
		people.push({
			person,
			stopped: stopped.has(stopKey(person)),
			stop: (await stopLink(env, origin, person, p.setting)) ?? ''
		});
	}
	return json({ ok: true, settings: `${origin}/my/settings`, people });
}
