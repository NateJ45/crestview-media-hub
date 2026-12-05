// Team chat, pure parts shared by the server module, the components and the tests: limits, how
// a message is cleaned and cut into text and links, who may be in a thread, and what a reader is
// shown. No bindings, no clock. Server side (D1, the only code that touches chat tables):
// src/lib/server/chat.ts. Plan: docs/CHAT-PLAN.md. README "Team chat".
//
// Never here: names or emails on the wire, `{@html}`, a second list of who may read a thread.
// A thread is readable by whoever can read the thing it is about, decided by that thing's own
// check (`shoots.read`, `readableTeams`, `mayManageEvent`).
import { can, type AnyRole } from '#lib/capabilities.js';
import { safeHref } from '#lib/blocks/inline.js';
import { mayManageEvent, readableTeams } from '#lib/events.js';
import type { TeamId } from '#lib/teams.js';

// ---------- limits ----------

/** The longest message, in characters. */
export const MAX_BODY = 1000;
/** Messages one person may post in any 60 seconds, across every room. */
export const RATE_PER_MINUTE = 8;
export const RATE_WINDOW_MS = 60_000;
/** Messages a screen asks for at once. */
export const PAGE_SIZE = 60;

// ---------- rooms ----------

/** What a room is. Step 1 makes only `thread`; the rest are the plan's later kinds. */
export const ROOM_KINDS = ['thread', 'team', 'custom', 'sunday'] as const;
export type RoomKind = (typeof ROOM_KINDS)[number];

/** The things a "Talk about this" thread may hang on. More arrive later (faults, posts, guides). */
export const THREAD_KINDS = ['shoot', 'event'] as const;
export type ThreadKind = (typeof THREAD_KINDS)[number];
export const isThreadKind = (v: unknown): v is ThreadKind =>
	(THREAD_KINDS as readonly unknown[]).includes(v);

/** A thing's id as the pages know it: the shoot and event ids the app makes. */
export const isSubjectId = (v: unknown): v is string =>
	typeof v === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(v);

/** The room id of a thread: fixed by its subject, so the first post makes it and nobody races. */
export const threadRoomId = (kind: ThreadKind, id: string) => `thread:${kind}:${id}`;

// ---------- who may be in a thread ----------

export interface SubjectView {
	/** The thing is gone for good or archived: read only. */
	readOnly: boolean;
}

/** A shoot's thread: whoever may read the shoot board. */
export function mayReadShootThread(roles: readonly AnyRole[]): boolean {
	return can(roles, 'shoots.read');
}

/**
 * An event's thread: a manager of the event's team (any team for coordinators), else a reader of
 * that team's events once it is not a draft. The same rule as the Events page.
 */
export function mayReadEventThread(
	roles: readonly AnyRole[],
	event: { team: TeamId; draft: boolean },
	youthOn: boolean
): boolean {
	if (mayManageEvent(roles, event.team)) return true;
	return !event.draft && readableTeams(roles, youthOn).includes(event.team);
}

// ---------- what a message says ----------

export type BodyProblem = 'empty' | 'long';

export const BODY_WORDS: Record<BodyProblem, string> = {
	empty: 'Write something first.',
	long: `That is a bit long. Keep it under ${MAX_BODY} characters.`
};

/**
 * Clean what a person typed: plain text only. Line breaks stay (at most one blank line in a
 * row), control characters and zero-width tricks go, edges are trimmed.
 */
export function cleanBody(
	raw: unknown
): { ok: true; body: string } | { ok: false; problem: BodyProblem } {
	const text = (typeof raw === 'string' ? raw : '')
		.replace(/\r\n?/g, '\n')
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u0009\u000b-\u001f\u007f​-‏‪-‮⁠﻿]/g, '')
		.replace(/[ \t]+\n/g, '\n')
		.replace(/\n{3,}/g, '\n\n')
		.trim();
	if (!text) return { ok: false, problem: 'empty' };
	if ([...text].length > MAX_BODY) return { ok: false, problem: 'long' };
	return { ok: true, body: text };
}

export type Segment = { t: 'text'; v: string } | { t: 'link'; v: string; href: string };

const URL_RE = /https?:\/\/[^\s<>"']+/gi;

/**
 * Cut a body into text and links for drawing as Svelte elements (never `{@html}`). Only
 * `https://` and `http://` addresses become links, and only when `safeHref` agrees; trailing
 * punctuation stays outside the link. Anything else is text, shown as typed.
 */
export function segments(body: string): Segment[] {
	const out: Segment[] = [];
	let at = 0;
	for (const m of body.matchAll(URL_RE)) {
		const start = m.index ?? 0;
		let url = m[0];
		const tail = /[.,;:!?)\]]+$/.exec(url);
		if (tail) url = url.slice(0, url.length - tail[0].length);
		if (!url || !safeHref(url)) continue;
		if (start > at) out.push({ t: 'text', v: body.slice(at, start) });
		out.push({ t: 'link', v: url, href: url });
		at = start + url.length;
	}
	if (at < body.length) out.push({ t: 'text', v: body.slice(at) });
	return out;
}

// ---------- what a reader is shown ----------

/** The first name of a rota name; a person with no name reads as "Someone". */
export const firstNameOf = (name: string): string => name.trim().split(/\s+/)[0] || 'Someone';

export type MessageState = 'shown' | 'down' | 'hidden';

export interface MessageRow {
	id: number;
	author: string;
	body: string;
	at: string;
	taken_down_at: string | null;
	hidden_at: string | null;
}

/** One message as a screen gets it. First names only; the author key never leaves the server. */
export interface ChatMessage {
	id: number;
	who: string;
	mine: boolean;
	at: string;
	state: MessageState;
	/** Empty for a team reader when the message is taken down or hidden. */
	body: string;
	/** Leaders only: the words of a taken-down or hidden message, marked, never shown to the team. */
	record: boolean;
}

export function messageState(m: Pick<MessageRow, 'taken_down_at' | 'hidden_at'>): MessageState {
	if (m.hidden_at) return 'hidden';
	if (m.taken_down_at) return 'down';
	return 'shown';
}

/**
 * What one person sees of one message. The team sees a taken-down or hidden message as a quiet
 * line with no words; leaders (`chat.oversee`) keep the words, marked as the record.
 */
export function viewMessage(
	m: MessageRow,
	viewer: { key: string; oversee: boolean },
	nameOf: (author: string) => string = firstNameOf
): ChatMessage {
	const state = messageState(m);
	const keep = state === 'shown' || viewer.oversee;
	return {
		id: m.id,
		who: nameOf(m.author),
		mine: m.author === viewer.key,
		at: m.at,
		state,
		body: keep ? m.body : '',
		record: state !== 'shown' && viewer.oversee
	};
}

export const STATE_WORDS: Record<Exclude<MessageState, 'shown'>, string> = {
	down: 'Taken down by the writer',
	hidden: 'Hidden by a leader'
};

/** The line every thread shows at the top: safeguarding in plain words, never church policy. */
export const LEADERS_READ_WORDS = 'Leaders can read this conversation.';

/** The words a refused post or action may show. Reasons a person should not learn stay vague. */
export const POST_WORDS = {
	rate: 'You are going quickly. Give it a minute and try again.',
	closed: 'This conversation is closed.',
	gone: 'That is not available now.'
} as const;

// ---------- how a thread is laid out ----------

const CHURCH_TZ = 'America/New_York';
/** Messages by the same person this close together read as one run (no repeated name). */
export const RUN_MS = 5 * 60_000;

/** The church-time calendar day of a moment, as YYYY-MM-DD. */
export const dayKey = (iso: string): string =>
	new Intl.DateTimeFormat('en-CA', {
		timeZone: CHURCH_TZ,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(new Date(iso));

/** "Today", "Yesterday" or "Mon, Dec 8" for the line between days. */
export function dayWords(iso: string, nowIso: string): string {
	const d = dayKey(iso);
	const now = dayKey(nowIso);
	if (d === now) return 'Today';
	const yesterday = dayKey(new Date(new Date(nowIso).getTime() - 86_400_000).toISOString());
	if (d === yesterday) return 'Yesterday';
	return new Date(iso).toLocaleDateString('en-US', {
		timeZone: CHURCH_TZ,
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	});
}

/** What sits before each message: a day line, the "New" line, and whether it starts a run. */
export interface Placed {
	m: ChatMessage;
	day: string | null;
	isNew: boolean;
	startsRun: boolean;
	endsRun: boolean;
}

export function place(
	messages: readonly ChatMessage[],
	readUpTo: number,
	nowIso: string
): Placed[] {
	let newShown = false;
	const out: Placed[] = messages.map((m, i) => {
		const prev = messages[i - 1];
		const newDay = !prev || dayKey(prev.at) !== dayKey(m.at);
		const isNew = !newShown && !m.mine && m.id > readUpTo && m.state === 'shown';
		if (isNew) newShown = true;
		const startsRun =
			newDay ||
			isNew ||
			!prev ||
			prev.who !== m.who ||
			prev.mine !== m.mine ||
			new Date(m.at).getTime() - new Date(prev.at).getTime() > RUN_MS ||
			prev.state !== 'shown' ||
			m.state !== 'shown';
		return { m, day: newDay ? dayWords(m.at, nowIso) : null, isNew, startsRun, endsRun: false };
	});
	for (let i = 0; i < out.length; i++) out[i].endsRun = !out[i + 1] || out[i + 1].startsRun;
	return out;
}
