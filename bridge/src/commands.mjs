// The one command the bridge accepts from the hub: a ProPresenter stage message, or its clear.
// It must carry a valid HMAC-SHA256 signature made with the bridge secret (the realtime sidecar
// signs it; nothing else holds the secret), be under a minute old, and not have been seen before.
// Anything else is dropped without a word to ProPresenter. Same shape and signed text as the
// hub's src/lib/booth-protocol.ts (the hub's booth-bridge.spec.ts checks they agree).
import { createHmac, timingSafeEqual } from 'node:crypto';

export const STAGE_TEXT_MAX = 120;
export const COMMAND_MAX_AGE_MS = 60_000;
const ID_RE = /^[A-Za-z0-9_-]{6,40}$/;
const KEYS = ['type', 'op', 'id', 'text', 'at', 'sig'];

/**
 * @param {string} text
 * @returns {string|null}
 */
export function cleanStageText(text) {
	if (typeof text !== 'string') return null;
	// eslint-disable-next-line no-control-regex
	if (/[\u0000-\u001f\u007f]/.test(text)) return null;
	const t = text.trim().replace(/\s+/g, ' ');
	return t.length >= 1 && t.length <= STAGE_TEXT_MAX ? t : null;
}

/**
 * The signed text, in the hub's fixed order.
 * @param {{ op: string, id: string, at: number, text: string }} c
 */
export const payload = (c) => `cmd|${c.op}|${c.id}|${c.at}|${c.text}`;

/**
 * Sign a command (used by tests; the sidecar signs the real ones).
 * @param {string} secret
 * @param {{ op: string, id: string, at: number, text: string }} c
 */
export const sign = (secret, c) => createHmac('sha256', secret).update(payload(c)).digest('hex');

/** Remembers the ids it has accepted, so a replayed command does nothing. */
export class CommandGate {
	/** @param {string} secret */
	constructor(secret, { now = () => Date.now() } = {}) {
		this.secret = secret;
		this.now = now;
		/** @type {string[]} */
		this.seen = [];
	}

	/**
	 * @param {unknown} raw a parsed frame
	 * @returns {{ op: 'stage'|'stage-clear', text: string }|null} what to do, or null to ignore it
	 */
	accept(raw) {
		if (!this.secret || !raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
		const o = /** @type {Record<string, unknown>} */ (raw);
		const own = Object.keys(o);
		if (own.length !== KEYS.length || own.some((k) => !KEYS.includes(k))) return null;
		if (o.type !== 'cmd' || (o.op !== 'stage' && o.op !== 'stage-clear')) return null;
		if (typeof o.id !== 'string' || !ID_RE.test(o.id)) return null;
		if (typeof o.at !== 'number' || !Number.isSafeInteger(o.at)) return null;
		if (Math.abs(this.now() - o.at) > COMMAND_MAX_AGE_MS) return null;
		if (typeof o.text !== 'string' || typeof o.sig !== 'string') return null;
		if (o.op === 'stage-clear' ? o.text !== '' : cleanStageText(o.text) !== o.text) return null;
		const want = Buffer.from(sign(this.secret, /** @type {any} */ (o)), 'utf8');
		const got = Buffer.from(o.sig, 'utf8');
		if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
		if (this.seen.includes(o.id)) return null;
		this.seen.push(o.id);
		if (this.seen.length > 100) this.seen.shift();
		return { op: o.op, text: o.text };
	}
}
