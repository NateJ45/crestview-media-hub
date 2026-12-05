// Content Security Policy violation reports (docs/REFERENCE.md "Security headers"). The route
// /csp-report reads them; each becomes ONE compact Workers Logs line holding the directive,
// the blocked resource's origin (or a keyword such as inline or eval) and the policy kind.
// Never the page address, a path, a query string, a sample of the code or anything personal.
// Nothing is stored. Lines are rationed per minute (per sender and in all) in this Worker's
// memory, so a flood of reports cannot fill the logs; the sender's address is never logged.
import { bodyText } from './read-capped.js';

export const MAX_REPORT_BYTES = 16 * 1024;
export const MAX_REPORTS = 20;
/** Lines logged a minute for one sender, and for everyone together, in one Worker. */
export const LINES_PER_SENDER = 40;
export const LINES_PER_MINUTE = 200;

let ration = { minute: -1, total: 0, senders: new Map<string, number>() };

/**
 * How many of `wanted` lines may be logged now for this sender (by address, kept in memory for
 * the current minute only). Returns 0 once the sender's or the Worker's share is used up.
 */
export function logAllowance(sender: string, wanted: number, now = Date.now()): number {
	const minute = Math.floor(now / 60_000);
	if (minute !== ration.minute) ration = { minute, total: 0, senders: new Map() };
	const used = ration.senders.get(sender) ?? 0;
	const n = Math.max(0, Math.min(wanted, LINES_PER_SENDER - used, LINES_PER_MINUTE - ration.total));
	if (n) {
		ration.senders.set(sender, used + n);
		ration.total += n;
	}
	return n;
}

export type CspLine = { csp: string; blocked: string; mode: 'report' | 'enforce' };

const KEYWORDS = new Set([
	'inline',
	'eval',
	'wasm-eval',
	'trusted-types-policy',
	'trusted-types-sink'
]);

/** The blocked resource, cut to its origin or a keyword: never a path or query. */
export function blockedOf(raw: unknown): string {
	if (typeof raw !== 'string' || !raw) return 'none';
	if (KEYWORDS.has(raw)) return raw;
	if (/^(data|blob|about|mediastream|filesystem):?$/.test(raw) || /^(data|blob):/.test(raw))
		return raw.split(':')[0] + ':';
	try {
		const u = new URL(raw);
		if (u.protocol === 'http:' || u.protocol === 'https:' || u.protocol.startsWith('ws'))
			return `${u.protocol}//${u.host}`;
		return u.protocol;
	} catch {
		return 'other';
	}
}

const DIRECTIVE = /^[a-z-]{3,40}$/;

function directiveOf(raw: unknown): string {
	if (typeof raw !== 'string') return 'unknown';
	// Old-style reports give the whole violated directive ("script-src 'self' ..."): first word.
	const word = raw.trim().split(/\s+/)[0]?.toLowerCase() ?? '';
	return DIRECTIVE.test(word) ? word : 'unknown';
}

function modeOf(raw: unknown): 'report' | 'enforce' {
	return raw === 'enforce' ? 'enforce' : 'report';
}

/**
 * Both report shapes: `application/csp-report` ({"csp-report": {...}}, report-uri) and
 * `application/reports+json` ([{type: "csp-violation", body: {...}}], report-to).
 */
export function parseCspReports(body: unknown): CspLine[] {
	const out: CspLine[] = [];
	const items = Array.isArray(body) ? body : [body];
	for (const item of items.slice(0, MAX_REPORTS)) {
		if (!item || typeof item !== 'object') continue;
		const o = item as Record<string, unknown>;
		const old = o['csp-report'];
		if (old && typeof old === 'object') {
			const r = old as Record<string, unknown>;
			out.push({
				csp: directiveOf(r['effective-directive'] ?? r['violated-directive']),
				blocked: blockedOf(r['blocked-uri']),
				mode: modeOf(r['disposition'])
			});
			continue;
		}
		if (o.type === 'csp-violation' && o.body && typeof o.body === 'object') {
			const r = o.body as Record<string, unknown>;
			out.push({
				csp: directiveOf(r.effectiveDirective),
				blocked: blockedOf(r.blockedURL),
				mode: modeOf(r.disposition)
			});
		}
	}
	return out;
}

/** The request body as JSON, or null when it is too big, the wrong type or not JSON. */
export async function readReportBody(request: Request): Promise<unknown> {
	const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
	if (type !== 'application/csp-report' && type !== 'application/reports+json') return null;
	// Refused unread when it says it is too big; reading stops at the cap when it does not say.
	const text = await bodyText(request, MAX_REPORT_BYTES);
	if (text === null) return null;
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}
