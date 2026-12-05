// Hub events (docs/CHAT-NEXT-PLAN.md section 7, README "Hub integrations"): the small, calm facts
// the outside services produce, waiting in an outbox for the chat build to turn into hub lines
// with `postHubLine`. Pure and import-free; tested in hub-events.spec.ts.
// A producer returns plain text only: never a person's name, slide words, lyrics, a secret or a
// booth address. `key` is stable, so the same thing is never told twice.

export const HUB_EVENT_KINDS = [
	'pp-playlist-loaded',
	'pp-playlist-diff',
	'pco-plan-times',
	'pco-decline',
	'pco-room-booking',
	'pco-checkins',
	'sermon-up',
	'live-now',
	'yt-live',
	'yt-peak',
	'yt-replay',
	'weather',
	'site-down',
	'site-up',
	'stream-down',
	'stream-up',
	'song-summary'
] as const;
export type HubEventKind = (typeof HUB_EVENT_KINDS)[number];

/**
 * Where a line belongs: the Sunday crew rooms (`crew`), Leaders only (`leaders`), the Sunday recap
 * (`recap`, counts for the written recap), or one event's room (`event`, with `subject` = its id).
 */
export type HubEventRoom = 'crew' | 'leaders' | 'recap' | 'event';

export interface HubEvent {
	key: string;
	kind: HubEventKind;
	room: HubEventRoom;
	/** The event id for room 'event', else ''. */
	subject?: string;
	text: string;
	/** A path inside the hub (starts with one slash), or none. */
	href?: string;
	/** ISO time the thing happened or was seen. */
	at: string;
}

export const EVENT_TEXT_MAX = 280;

/** Printable, one line, trimmed, at most EVENT_TEXT_MAX characters. */
export function cleanEventText(v: unknown): string {
	if (typeof v !== 'string') return '';
	// eslint-disable-next-line no-control-regex
	const t = v
		.replace(/[\u0000-\u001f\u007f]+/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return t.length <= EVENT_TEXT_MAX ? t : `${t.slice(0, EVENT_TEXT_MAX - 1).trimEnd()}…`;
}

/** A stable dedupe key from parts, e.g. eventKey('pco-plan-times', '2026-12-14', 'Traditional'). */
export function eventKey(...parts: (string | number)[]): string {
	return parts
		.map((p) => String(p).replace(/[^A-Za-z0-9._@:-]+/g, '-'))
		.join(':')
		.slice(0, 160);
}

/** Only a path inside the hub is kept as a link. */
export const cleanHref = (v: unknown): string =>
	typeof v === 'string' && /^\/(?![/\\])[^\s\u0000-\u001f]*$/.test(v) ? v : '';

/** The event as stored and handed on, or null when it is not a well-formed one. */
export function cleanHubEvent(e: HubEvent): HubEvent | null {
	const text = cleanEventText(e.text);
	if (!e.key || !text || !HUB_EVENT_KINDS.includes(e.kind)) return null;
	if (!['crew', 'leaders', 'recap', 'event'].includes(e.room)) return null;
	if (e.room === 'event' && !e.subject) return null;
	return {
		key: e.key.slice(0, 160),
		kind: e.kind,
		room: e.room,
		subject: e.room === 'event' ? e.subject : '',
		text,
		href: cleanHref(e.href),
		at: e.at
	};
}

/** A Worker secret or var by name, as a trimmed string, or ''. */
export function envText(env: Record<string, unknown>, name: string): string {
	const v = env[name];
	return typeof v === 'string' ? v.trim() : '';
}
