// Voice rooms in team chat (docs/REFERENCE.md "Team chat", "Voice"; docs/CHAT-PLAN.md "Voice choices").
//
// The browser talks only to the hub (/my/chat/voice). The hub talks to two things:
//  - Cloudflare Realtime SFU (`rtc.live.cloudflare.com/v1/apps/<appId>`), with the bearer token.
//    The app id and token are Worker secrets: never sent to a browser, printed or logged (an error
//    names the HTTP status only). Audio only: the hub publishes exactly one track per person, the
//    microphone, under the name `mic`, and never a video or screen track.
//  - The realtime sidecar's room object (`POST /voice`), which keeps who is in each call while they
//    are in it (person key, SFU session, mic mid) and nudges that room's sockets with a counter.
//    SFU session ids stay between the hub and the sidecar: the page gets an opaque id per person.
//
// Every call re-checks the door: the switch (`chatVoice` with `teamChat`), both secrets,
// `chat.voice`, then `accessForRoom` (so under-18s are out while chatMinors is off, exactly as in
// chat), a voice room kind (team, Leaders, Sunday crew) and an open room (`mayPost`).
//
// Stored: participant-minutes and joins per month (`voice_usage`, counts only) and a person's own
// open mic choice (`voice_prefs`). No recording, no names in counts, no audit row per call.
import { can } from '#lib/capabilities.js';
import { firstNameOf } from '#lib/chat.js';
import { chatVoiceOn } from '#lib/hub-settings.js';
import { CHURCH_TZ } from '#lib/service-status.js';
import { accessForRoom, type ChatViewer, type OkAccess } from './chat.js';
import { getHubSettings } from './hub-settings.js';

export const SFU_BASE = 'https://rtc.live.cloudflare.com/v1/apps';
/** Cloudflare's STUN server: the only ICE server the page is given (no TURN yet). */
export const ICE_SERVERS = [{ urls: 'stun:stun.cloudflare.com:3478' }] as const;
/** The one track a person publishes. */
export const MIC_TRACK = 'mic';
/** Room kinds with a call. Custom rooms, threads and asks have none. */
export const VOICE_KINDS = ['team', 'leaders', 'sunday'] as const;
/** Rooms one list call may ask about (the rail's voice rooms). */
export const MAX_LIST_ROOMS = 20;
const MAX_SDP = 30_000;

export interface VoiceEnv {
	REALTIME_SFU_APP_ID?: string;
	REALTIME_SFU_TOKEN?: string;
	REALTIME?: Fetcher;
	NOTIFY_SECRET?: string;
}

export const voiceKeysSet = (env: VoiceEnv): boolean =>
	!!env.REALTIME_SFU_APP_ID && !!env.REALTIME_SFU_TOKEN && !!env.REALTIME && !!env.NOTIFY_SECRET;

export const isVoiceKind = (kind: string): boolean =>
	(VOICE_KINDS as readonly string[]).includes(kind);

export const isSdp = (v: unknown): v is string =>
	typeof v === 'string' && v.length <= MAX_SDP && v.startsWith('v=0');
export const isMid = (v: unknown): v is string =>
	typeof v === 'string' && /^[A-Za-z0-9_-]{1,32}$/.test(v);
const isPid = (v: unknown): v is string => typeof v === 'string' && /^[a-f0-9]{16}$/.test(v);

// ---------- the month and its count ----------

/** 'YYYY-MM' in church time. */
export function monthOf(now = new Date()): string {
	const parts = new Intl.DateTimeFormat('en-CA', {
		timeZone: CHURCH_TZ,
		year: 'numeric',
		month: '2-digit'
	}).formatToParts(now);
	const y = parts.find((p) => p.type === 'year')?.value ?? '0000';
	const m = parts.find((p) => p.type === 'month')?.value ?? '01';
	return `${y}-${m}`;
}

export async function monthUsage(
	db: D1Database,
	month = monthOf()
): Promise<{ minutes: number; joins: number }> {
	const r = await db
		.prepare(`SELECT minutes, joins FROM voice_usage WHERE month = ?`)
		.bind(month)
		.first<{ minutes: number; joins: number }>();
	return { minutes: r?.minutes ?? 0, joins: r?.joins ?? 0 };
}

export async function addUsage(
	db: D1Database,
	minutes: number,
	joins: number,
	month = monthOf()
): Promise<void> {
	const m = Math.max(0, Math.floor(minutes));
	const j = Math.max(0, Math.floor(joins));
	if (!m && !j) return;
	await db
		.prepare(
			`INSERT INTO voice_usage (month, minutes, joins) VALUES (?, ?, ?)
			 ON CONFLICT(month) DO UPDATE SET minutes = minutes + excluded.minutes, joins = joins + excluded.joins`
		)
		.bind(month, m, j)
		.run();
}

/** The calm line while the month's minutes are used up. */
export const RESTING_WORDS = 'Voice is resting until the 1st.';

export interface VoiceStatus {
	/** Switch on, keys set and this person may use voice. */
	on: boolean;
	/** The month's minutes have reached the cap. */
	resting: boolean;
}

/** Is voice on for this person at all? Cheap: settings and the month's row. */
export async function voiceStatus(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	now = new Date()
): Promise<VoiceStatus> {
	const s = await getHubSettings(db);
	if (!chatVoiceOn(s) || !voiceKeysSet(env) || !v.key || !can(v.roles, 'chat.voice'))
		return { on: false, resting: false };
	const used = await monthUsage(db, monthOf(now));
	return { on: true, resting: used.minutes >= s.voiceMinutesCap };
}

/** The door for one room's call. Null for every refusal (the route answers a plain 404). */
export async function voiceAccess(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	roomId: unknown,
	now = new Date()
): Promise<OkAccess | null> {
	if (typeof roomId !== 'string') return null;
	const s = await getHubSettings(db);
	if (!chatVoiceOn(s) || !voiceKeysSet(env) || !v.key || !can(v.roles, 'chat.voice')) return null;
	const a = await accessForRoom(db, v, roomId, now);
	if (!a.ok || !isVoiceKind(a.kind) || !a.mayPost) return null;
	return a;
}

// ---------- Realtime SFU (server side only) ----------

/** An SFU problem. The message names the step and HTTP status only, never the token. */
export class SfuError extends Error {}

async function sfu(env: VoiceEnv, method: string, path: string, body?: unknown): Promise<unknown> {
	const res = await fetch(
		`${SFU_BASE}/${encodeURIComponent(env.REALTIME_SFU_APP_ID ?? '')}${path}`,
		{
			method,
			headers: {
				authorization: `Bearer ${env.REALTIME_SFU_TOKEN ?? ''}`,
				'content-type': 'application/json'
			},
			body: body === undefined ? undefined : JSON.stringify(body)
		}
	);
	if (!res.ok) throw new SfuError(`sfu ${path.split('/').pop()} ${res.status}`);
	return res.json().catch(() => ({}));
}

interface SfuTrack {
	mid?: string;
	trackName?: string;
	sessionId?: string;
	errorCode?: string;
}
interface SfuReply {
	sessionId?: string;
	errorCode?: string;
	requiresImmediateRenegotiation?: boolean;
	sessionDescription?: { type?: string; sdp?: string };
	tracks?: SfuTrack[];
}

const okReply = (r: unknown, step: string): SfuReply => {
	const x = (r ?? {}) as SfuReply;
	if (x.errorCode) throw new SfuError(`sfu ${step} ${x.errorCode}`);
	return x;
};

/** POST /sessions/new: a session for one browser's PeerConnection. */
export async function newSession(env: VoiceEnv): Promise<string> {
	const r = okReply(await sfu(env, 'POST', '/sessions/new'), 'session');
	if (typeof r.sessionId !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(r.sessionId))
		throw new SfuError('sfu session missing');
	return r.sessionId;
}

/** POST /sessions/<id>/tracks/new with the browser's offer: publish the microphone only. */
export async function publishMic(
	env: VoiceEnv,
	session: string,
	sdp: string,
	mid: string
): Promise<string> {
	const r = okReply(
		await sfu(env, 'POST', `/sessions/${session}/tracks/new`, {
			sessionDescription: { type: 'offer', sdp },
			tracks: [{ location: 'local', mid, trackName: MIC_TRACK }]
		}),
		'publish'
	);
	if (r.tracks?.some((t) => t.errorCode)) throw new SfuError('sfu publish track');
	if (r.sessionDescription?.type !== 'answer' || typeof r.sessionDescription.sdp !== 'string')
		throw new SfuError('sfu publish answer');
	return r.sessionDescription.sdp;
}

/** POST /sessions/<id>/tracks/new with remote tracks: subscribe to other people's microphones. */
export async function pullTracks(
	env: VoiceEnv,
	session: string,
	remotes: { session: string }[]
): Promise<{ offer: string | null; tracks: { mid: string; session: string }[] }> {
	const r = okReply(
		await sfu(env, 'POST', `/sessions/${session}/tracks/new`, {
			tracks: remotes.map((x) => ({
				location: 'remote',
				sessionId: x.session,
				trackName: MIC_TRACK
			}))
		}),
		'pull'
	);
	const tracks: { mid: string; session: string }[] = [];
	(r.tracks ?? []).forEach((t, i) => {
		const from = t.sessionId ?? remotes[i]?.session;
		if (!t.errorCode && isMid(t.mid) && from) tracks.push({ mid: t.mid, session: from });
	});
	const offer =
		r.requiresImmediateRenegotiation && r.sessionDescription?.type === 'offer'
			? (r.sessionDescription.sdp ?? null)
			: null;
	return { offer, tracks };
}

/** PUT /sessions/<id>/renegotiate with the browser's answer. */
export async function renegotiate(env: VoiceEnv, session: string, sdp: string): Promise<void> {
	okReply(
		await sfu(env, 'PUT', `/sessions/${session}/renegotiate`, {
			sessionDescription: { type: 'answer', sdp }
		}),
		'renegotiate'
	);
}

/** PUT /sessions/<id>/tracks/close, forced (no SDP): stop forwarding these mids. */
export async function closeTracks(env: VoiceEnv, session: string, mids: string[]): Promise<void> {
	if (!mids.length) return;
	await sfu(env, 'PUT', `/sessions/${session}/tracks/close`, {
		tracks: mids.map((mid) => ({ mid })),
		force: true
	});
}

// ---------- the sidecar's room object ----------

interface Member {
	who: string;
	s: string;
	m: string;
	mu: boolean;
	j: number;
}

async function sidecar<T>(env: VoiceEnv, path: string, body: unknown): Promise<T> {
	const res = await env.REALTIME!.fetch(`https://realtime${path}`, {
		method: 'POST',
		headers: {
			authorization: `Bearer ${env.NOTIFY_SECRET}`,
			'content-type': 'application/json'
		},
		body: JSON.stringify(body)
	});
	if (!res.ok) throw new Error(`voice room ${res.status}`);
	return (await res.json()) as T;
}

type OpResult<R> = { reply: R; minutes: number };

async function roomOp<R>(env: VoiceEnv, body: Record<string, unknown>): Promise<OpResult<R>> {
	return sidecar<OpResult<R>>(env, '/voice', body);
}

async function members(db: D1Database, env: VoiceEnv, room: string): Promise<Member[]> {
	const r = await roomOp<{ members?: Member[] }>(env, { op: 'list', room });
	await addUsage(db, r.minutes, 0);
	return r.reply.members ?? [];
}

// ---------- what the page sees ----------

/** An opaque id for a person in one room's call: stable for the call, says nothing by itself. */
export async function personId(secret: string, room: string, who: string): Promise<string> {
	const key = await crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const sig = await crypto.subtle.sign(
		'HMAC',
		key,
		new TextEncoder().encode(`voice1.${room}.${who}`)
	);
	return [...new Uint8Array(sig).slice(0, 8)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export interface VoicePerson {
	id: string;
	/** First name only. */
	name: string;
	muted: boolean;
	me: boolean;
}

const nameOf = (who: string) => (who.startsWith('guest:') ? 'Someone' : firstNameOf(who));

async function people(
	env: VoiceEnv,
	room: string,
	list: Member[],
	me: string
): Promise<VoicePerson[]> {
	return Promise.all(
		list.map(async (m) => ({
			id: await personId(env.NOTIFY_SECRET!, room, m.who),
			name: nameOf(m.who),
			muted: m.mu,
			me: m.who === me
		}))
	);
}

/** Who is in each of these rooms' calls, for the rooms this person may join. Others are left out. */
export async function voiceList(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	roomIds: string[],
	now = new Date()
): Promise<Record<string, VoicePerson[]>> {
	const wanted = [...new Set(roomIds)].slice(0, MAX_LIST_ROOMS);
	const allowed: string[] = [];
	for (const id of wanted) if (await voiceAccess(db, env, v, id, now)) allowed.push(id);
	if (!allowed.length) return {};
	const r = await sidecar<{ rooms: Record<string, { members?: Member[] }> }>(env, '/voice/list', {
		rooms: allowed
	});
	const out: Record<string, VoicePerson[]> = {};
	for (const id of allowed) out[id] = await people(env, id, r.rooms[id]?.members ?? [], v.key);
	return out;
}

export type JoinOutcome =
	{ ok: true; sdp: string } | { ok: false; reason: 'resting' | 'full' | 'failed' };

/** Join a room's call: a new SFU session, the mic published from the browser's offer. */
export async function voiceJoin(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	room: string,
	sdp: string,
	mid: string,
	now = new Date()
): Promise<JoinOutcome> {
	const status = await voiceStatus(db, env, v, now);
	if (status.resting) return { ok: false, reason: 'resting' };
	try {
		const session = await newSession(env);
		const answer = await publishMic(env, session, sdp, mid);
		const r = await roomOp<{ ok: boolean; full?: boolean; prev?: { s: string; m: string } | null }>(
			env,
			{ op: 'join', room, who: v.key, session, mid }
		);
		await addUsage(db, r.minutes, r.reply.ok ? 1 : 0);
		if (!r.reply.ok) {
			await closeTracks(env, session, [mid]).catch(() => {});
			return { ok: false, reason: 'full' };
		}
		// The same person from another tab or device: that older connection stops sending.
		if (r.reply.prev) await closeTracks(env, r.reply.prev.s, [r.reply.prev.m]).catch(() => {});
		return { ok: true, sdp: answer };
	} catch (e) {
		console.error('voice join failed', e instanceof Error ? e.message : 'unknown');
		return { ok: false, reason: 'failed' };
	}
}

/** The caller's own place in the call, or null when they are not in it. */
async function mine(db: D1Database, env: VoiceEnv, v: ChatViewer, room: string) {
	const list = await members(db, env, room);
	return { me: list.find((m) => m.who === v.key) ?? null, list };
}

export type PullOutcome =
	{ ok: true; offer: string | null; tracks: { mid: string; id: string }[] } | { ok: false };

/** Subscribe to everyone else's microphone the page does not have yet (`have`: opaque ids). */
export async function voicePull(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	room: string,
	have: unknown
): Promise<PullOutcome> {
	const already = new Set(Array.isArray(have) ? have.filter(isPid).slice(0, 50) : []);
	try {
		const { me, list } = await mine(db, env, v, room);
		if (!me) return { ok: false };
		const others: { session: string; id: string }[] = [];
		for (const m of list) {
			if (m.who === v.key) continue;
			const id = await personId(env.NOTIFY_SECRET!, room, m.who);
			if (!already.has(id)) others.push({ session: m.s, id });
		}
		if (!others.length) return { ok: true, offer: null, tracks: [] };
		const r = await pullTracks(env, me.s, others);
		const idOf = new Map(others.map((o) => [o.session, o.id]));
		return {
			ok: true,
			offer: r.offer,
			tracks: r.tracks.flatMap((t) =>
				idOf.has(t.session) ? [{ mid: t.mid, id: idOf.get(t.session)! }] : []
			)
		};
	} catch (e) {
		console.error('voice pull failed', e instanceof Error ? e.message : 'unknown');
		return { ok: false };
	}
}

/** The browser's answer to the SFU's offer after a pull. */
export async function voiceAnswer(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	room: string,
	sdp: string
): Promise<boolean> {
	try {
		const { me } = await mine(db, env, v, room);
		if (!me) return false;
		await renegotiate(env, me.s, sdp);
		return true;
	} catch (e) {
		console.error('voice answer failed', e instanceof Error ? e.message : 'unknown');
		return false;
	}
}

/** Stop receiving the tracks of people who left (mids on the caller's own connection). */
export async function voiceDrop(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	room: string,
	mids: unknown
): Promise<boolean> {
	const list = Array.isArray(mids) ? mids.filter(isMid).slice(0, 50) : [];
	try {
		const { me } = await mine(db, env, v, room);
		if (!me || !list.length) return !!me;
		// Never the caller's own microphone through this door.
		await closeTracks(
			env,
			me.s,
			list.filter((m) => m !== me.m)
		);
		return true;
	} catch {
		return false;
	}
}

export type BeatOutcome = { in: true } | { in: false; reason: 'out' | 'resting' };

/**
 * Still here (every minute): counts the minutes the room hands back. Leaves for the person when
 * the door has shut on them since they joined (moved off the crew, chat switched off) or the month
 * has reached the cap. `access` is the route's fresh `voiceAccess` (null = shut).
 */
export async function voiceBeat(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	room: string,
	muted: boolean,
	access: OkAccess | null,
	now = new Date()
): Promise<BeatOutcome> {
	if (!access) {
		await voiceLeave(db, env, v, room).catch(() => {});
		return { in: false, reason: 'out' };
	}
	const r = await roomOp<{ in: boolean }>(env, { op: 'beat', room, who: v.key, muted });
	await addUsage(db, r.minutes, 0);
	if (!r.reply.in) return { in: false, reason: 'out' };
	if ((await voiceStatus(db, env, v, now)).resting) {
		await voiceLeave(db, env, v, room);
		return { in: false, reason: 'resting' };
	}
	return { in: true };
}

/** Leave a call: the room forgets the person and their microphone stops at the SFU. */
export async function voiceLeave(
	db: D1Database,
	env: VoiceEnv,
	v: ChatViewer,
	room: string
): Promise<void> {
	if (!voiceKeysSet(env) || !v.key) return;
	const r = await roomOp<{ prev?: { s: string; m: string } | null }>(env, {
		op: 'leave',
		room,
		who: v.key
	});
	await addUsage(db, r.minutes, 0);
	if (r.reply.prev) await closeTracks(env, r.reply.prev.s, [r.reply.prev.m]).catch(() => {});
}

// ---------- a person's own choice ----------

/** Open mic in Sunday crew rooms (push to talk is the default there). The person's own row. */
export async function getOpenMic(db: D1Database, v: ChatViewer): Promise<boolean> {
	if (!v.key) return false;
	const r = await db
		.prepare(`SELECT open_mic FROM voice_prefs WHERE person = ?`)
		.bind(v.key)
		.first<{ open_mic: number }>();
	return !!r?.open_mic;
}

export async function setOpenMic(db: D1Database, v: ChatViewer, on: boolean): Promise<void> {
	if (!v.key) return;
	await db
		.prepare(
			`INSERT INTO voice_prefs (person, open_mic, updated_at) VALUES (?, ?, ?)
			 ON CONFLICT(person) DO UPDATE SET open_mic = excluded.open_mic, updated_at = excluded.updated_at`
		)
		.bind(v.key, on ? 1 : 0, new Date().toISOString())
		.run();
}
