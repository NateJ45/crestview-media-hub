// Voice rooms in team chat (docs/REFERENCE.md "Team chat", "Voice"), kept pure so the hub's tests can check it
// (src/lib/voice-wire.spec.ts). The ChatRoom Durable Object for a room keeps who is in that room's
// call while they are in it, and nothing after: a member is the hub's person key, their Realtime
// SFU session and the mid of their one microphone track. The hub is the only caller (Bearer
// NOTIFY_SECRET); session ids never leave the hub and this Worker.
//
// The nudge on the room's socket is {type:'voice', room, rev}: a room id and a counter, never a
// name. A screen that hears it asks the hub (which re-checks access) who is in.
//
// Minutes: the room counts whole participant-minutes per member (`c` moves forward by the minutes
// it hands back), so a client beating faster cannot count more than the time it was really in.

import { isRoomId } from './chat';

/** A member not heard from for this long has gone (closed laptop, lost signal). */
export const VOICE_STALE_MS = 75_000;
/** People one call may hold: a team or a crew is far under this. */
export const MAX_VOICE = 25;
const MINUTE = 60_000;

export interface Member {
	/** The SFU session id (hub and this Worker only). */
	s: string;
	/** The mid of the member's microphone track in that session. */
	m: string;
	/** Joined at, ms. */
	j: number;
	/** Last heard from, ms. */
	t: number;
	/** Minutes counted up to here, ms. */
	c: number;
	/** Muted (shown beside the name as a word and an icon). */
	mu: boolean;
}
export type Members = Record<string, Member>;

export const isWho = (v: unknown): v is string =>
	typeof v === 'string' && v.length > 0 && v.length <= 120 && !/[\u0000-\u001f]/.test(v);
export const isSessionId = (v: unknown): v is string =>
	typeof v === 'string' && /^[A-Za-z0-9_-]{8,128}$/.test(v);
export const isMid = (v: unknown): v is string =>
	typeof v === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(v);

export type VoiceOp =
	| { op: 'join'; room: string; who: string; session: string; mid: string }
	| { op: 'beat'; room: string; who: string; muted: boolean }
	| { op: 'leave'; room: string; who: string }
	| { op: 'list'; room: string };

/** A checked op from the hub, else null. Anything else it sent is dropped. */
export function parseVoiceOp(body: unknown): VoiceOp | null {
	const b = body as Record<string, unknown> | null;
	if (!b || typeof b !== 'object' || !isRoomId(b.room)) return null;
	const room = b.room;
	if (b.op === 'list') return { op: 'list', room };
	if (!isWho(b.who)) return null;
	if (b.op === 'join' && isSessionId(b.session) && isMid(b.mid))
		return { op: 'join', room, who: b.who, session: b.session, mid: b.mid };
	if (b.op === 'beat') return { op: 'beat', room, who: b.who, muted: b.muted === true };
	if (b.op === 'leave') return { op: 'leave', room, who: b.who };
	return null;
}

/** The socket frame for a voice change. A counter only. */
export function voiceNudge(room: string, rev: number): string {
	return JSON.stringify({ type: 'voice', room, rev });
}

/**
 * Whole minutes since `c`, and where the count now stands. `final` (leaving) rounds a last part
 * minute of 30 seconds or more up, so short calls still count.
 */
export function minutesDue(
	c: number,
	now: number,
	final = false
): { minutes: number; next: number } {
	if (!(now > c)) return { minutes: 0, next: c };
	const whole = Math.floor((now - c) / MINUTE);
	const extra = final && now - c - whole * MINUTE >= MINUTE / 2 ? 1 : 0;
	return { minutes: whole + extra, next: c + (whole + extra) * MINUTE };
}

/** Members still heard from, and the minutes owed for the ones that went quiet. */
export function prune(
	members: Members,
	now: number
): { members: Members; minutes: number; gone: number } {
	const out: Members = {};
	let minutes = 0;
	let gone = 0;
	for (const [who, m] of Object.entries(members)) {
		if (now - m.t <= VOICE_STALE_MS) out[who] = m;
		else {
			// Count up to when they were last heard from, never the silence after.
			minutes += minutesDue(m.c, m.t, true).minutes;
			gone++;
		}
	}
	return { members: out, minutes, gone };
}

export type VoiceReply =
	| { ok: true; prev: { s: string; m: string } | null; minutes: number }
	| { ok: false; full: true }
	| { in: boolean; minutes: number }
	| { prev: { s: string; m: string } | null; minutes: number }
	| { members: { who: string; s: string; m: string; mu: boolean; j: number }[] };

/** One op over the members. `changed` says whether the room's screens should be nudged. */
export function applyVoiceOp(
	members: Members,
	op: VoiceOp,
	now: number
): { members: Members; changed: boolean; reply: VoiceReply; minutes: number } {
	const pruned = prune(members, now);
	const ms = pruned.members;
	let changed = pruned.gone > 0;
	if (op.op === 'list') {
		const list = Object.entries(ms)
			.sort((a, b) => a[1].j - b[1].j)
			.map(([who, m]) => ({ who, s: m.s, m: m.m, mu: m.mu, j: m.j }));
		return { members: ms, changed, reply: { members: list }, minutes: pruned.minutes };
	}
	const had = ms[op.who];
	if (op.op === 'join') {
		if (!had && Object.keys(ms).length >= MAX_VOICE)
			return { members: ms, changed, reply: { ok: false, full: true }, minutes: pruned.minutes };
		const owed = had ? minutesDue(had.c, now, true).minutes : 0;
		const next = {
			...ms,
			[op.who]: { s: op.session, m: op.mid, j: now, t: now, c: now, mu: false }
		};
		return {
			members: next,
			changed: true,
			reply: { ok: true, prev: had ? { s: had.s, m: had.m } : null, minutes: owed },
			minutes: pruned.minutes + owed
		};
	}
	if (op.op === 'beat') {
		if (!had)
			return { members: ms, changed, reply: { in: false, minutes: 0 }, minutes: pruned.minutes };
		const due = minutesDue(had.c, now);
		if (had.mu !== op.muted) changed = true;
		const next = { ...ms, [op.who]: { ...had, t: now, c: due.next, mu: op.muted } };
		return {
			members: next,
			changed,
			reply: { in: true, minutes: due.minutes },
			minutes: pruned.minutes + due.minutes
		};
	}
	// leave
	if (!had)
		return { members: ms, changed, reply: { prev: null, minutes: 0 }, minutes: pruned.minutes };
	const owed = minutesDue(had.c, now, true).minutes;
	const next = { ...ms };
	delete next[op.who];
	return {
		members: next,
		changed: true,
		reply: { prev: { s: had.s, m: had.m }, minutes: owed },
		minutes: pruned.minutes + owed
	};
}
