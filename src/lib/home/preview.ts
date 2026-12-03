// "Show this home as of" (docs/TEAMS-PLAN.md, build order 4d): a coordinator opens `/my?at=
// 2026-12-06T09:30` and sees the home as it would look at that church time, read only. Pure
// helpers shared by the page load, the write guard in hooks.server.ts and the tests. `at` is
// ignored for anyone without `rota.read`, so a volunteer who types it gets their real home.
import { can, type AnyRole } from '#lib/capabilities.js';
import { churchTimeToUtc } from '#lib/service-status.js';

const AT = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/;

/** The moment `at` names on the church clock, or null when it is missing or not a real time. */
export function parseAt(raw: string | null | undefined): Date | null {
	const m = AT.exec(raw ?? '');
	return m ? churchTimeToUtc(m[1], m[2]) : null;
}

/** The preview moment for this viewer: `at` for someone who may read the rota, else null. */
export function previewFor(roles: readonly AnyRole[], at: string | null | undefined): Date | null {
	return can(roles, 'rota.read') ? parseAt(at) : null;
}

/** "2026-12-06T09:30" as the church clock reads it, for the control's value. */
export function atValue(at: string | null | undefined): string {
	const m = AT.exec(at ?? '');
	return m ? `${m[1]}T${m[2]}` : '';
}

/** "Sunday 6 December, 9:30 am" for the banner, from the `at` value. Empty when it is not a time. */
export function previewWords(value: string | null | undefined): string {
	const m = AT.exec(value ?? '');
	if (!m) return '';
	const d = new Date(`${m[1]}T12:00:00Z`);
	const part = (o: Intl.DateTimeFormatOptions) =>
		new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }).format(d);
	const [h, min] = m[2].split(':').map(Number);
	const clock = `${h % 12 || 12}:${String(min).padStart(2, '0')} ${h >= 12 ? 'pm' : 'am'}`;
	return `${part({ weekday: 'long' })} ${d.getUTCDate()} ${part({ month: 'long' })}, ${clock}`;
}

/**
 * Is this request a write sent from a previewed home? The page the request came from
 * (its Referer) is `/my` with an `at` the clock can read. Every form and fetch on that page
 * sends it, so one check in the hook refuses them all, whatever route they hit.
 */
export function isPreviewWrite(method: string, referer: string | null, origin: string): boolean {
	if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS' || !referer) return false;
	try {
		const u = new URL(referer);
		if (u.origin !== origin) return false;
		if (u.pathname !== '/my' && u.pathname !== '/my/') return false;
		return parseAt(u.searchParams.get('at')) !== null;
	} catch {
		return false;
	}
}
