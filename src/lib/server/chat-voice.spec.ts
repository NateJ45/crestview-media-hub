// Voice rooms on the hub (server/chat-voice.ts). The Realtime SFU is never called: fetch is mocked
// and checked for the exact endpoints and bodies, and the sidecar's room object is the real pure
// logic (voice.ts) behind a fake service binding. Placeholder names only.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { applyVoiceOp, parseVoiceOp, type Members } from '../../../workers/realtime/src/voice.js';
import { memoryD1 } from './d1-sqlite.testutil';
import type { ChatViewer } from './chat';
import {
	MIC_TRACK,
	addUsage,
	getOpenMic,
	monthOf,
	monthUsage,
	setOpenMic,
	voiceAccess,
	voiceBeat,
	voiceJoin,
	voiceLeave,
	voiceList,
	voicePull,
	voiceStatus,
	type VoiceEnv
} from './chat-voice';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';

let db: ReturnType<typeof memoryD1>;
const TOKEN = 'test-token-never-real';
const APP = 'app123';

const viewer = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = viewer('Sam', ['volunteer', 'av:member']);
const pat = viewer('Pat', ['volunteer', 'av:member']);
const alex = viewer('Alex', ['volunteer', 'creative:member']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}

// ---- the fake sidecar: the real room logic in memory ----
let rooms: Record<string, Members>;
let clock: number;
const sidecarCalls: unknown[] = [];
const REALTIME = {
	async fetch(input: string, init: RequestInit) {
		const url = new URL(input);
		const body = JSON.parse(String(init.body));
		sidecarCalls.push({ path: url.pathname, body });
		if ((init.headers as Record<string, string>).authorization !== 'Bearer notify') {
			return new Response('no', { status: 401 });
		}
		if (url.pathname === '/voice/list') {
			const out: Record<string, unknown> = {};
			for (const r of body.rooms) {
				const res = applyVoiceOp(rooms[r] ?? {}, { op: 'list', room: r }, clock);
				rooms[r] = res.members;
				out[r] = res.reply;
			}
			return Response.json({ rooms: out });
		}
		const op = parseVoiceOp(body)!;
		const res = applyVoiceOp(rooms[op.room] ?? {}, op, clock);
		rooms[op.room] = res.members;
		return Response.json({ reply: res.reply, minutes: res.minutes });
	}
} as unknown as Fetcher;

const env: VoiceEnv = {
	REALTIME_SFU_APP_ID: APP,
	REALTIME_SFU_TOKEN: TOKEN,
	REALTIME,
	NOTIFY_SECRET: 'notify'
};

// ---- the mocked SFU ----
type Call = { url: string; method: string; auth: string; body: unknown };
let sfuCalls: Call[];
let sessionN: number;
let sfuFail = false;
function sfuFetch(url: string, init: RequestInit) {
	const body = init.body ? JSON.parse(String(init.body)) : undefined;
	sfuCalls.push({
		url,
		method: String(init.method),
		auth: (init.headers as Record<string, string>).authorization,
		body
	});
	if (!url.startsWith(`https://rtc.live.cloudflare.com/v1/apps/${APP}/`))
		throw new Error('unexpected host');
	if (sfuFail) return Promise.resolve(new Response('nope', { status: 500 }));
	if (url.endsWith('/sessions/new'))
		return Promise.resolve(
			Response.json({ sessionId: `session${String(++sessionN).padStart(4, '0')}` })
		);
	if (url.endsWith('/tracks/new') && body.sessionDescription)
		return Promise.resolve(
			Response.json({
				requiresImmediateRenegotiation: false,
				sessionDescription: { type: 'answer', sdp: 'v=0 answer' },
				tracks: [{ mid: body.tracks[0].mid, trackName: MIC_TRACK }]
			})
		);
	if (url.endsWith('/tracks/new'))
		return Promise.resolve(
			Response.json({
				requiresImmediateRenegotiation: true,
				sessionDescription: { type: 'offer', sdp: 'v=0 offer' },
				tracks: body.tracks.map((t: { sessionId: string }, i: number) => ({
					mid: String(i + 5),
					sessionId: t.sessionId,
					trackName: MIC_TRACK
				}))
			})
		);
	return Promise.resolve(Response.json({ requiresImmediateRenegotiation: false, tracks: [] }));
}

beforeEach(async () => {
	db = memoryD1();
	rooms = {};
	clock = Date.now();
	sfuCalls = [];
	sessionN = 0;
	sfuFail = false;
	sidecarCalls.length = 0;
	vi.stubGlobal('fetch', vi.fn(sfuFetch));
	vi.spyOn(Date, 'now').mockImplementation(() => clock);
	await settings({ teamChat: true, chatVoice: true });
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe('the door', () => {
	it('is shut while the switch, chat or a secret is off', async () => {
		await settings({ teamChat: true, chatVoice: false });
		expect(await voiceAccess(db, env, sam, 'team:av')).toBeNull();
		expect((await voiceStatus(db, env, sam)).on).toBe(false);
		await settings({ teamChat: false, chatVoice: true });
		expect(await voiceAccess(db, env, sam, 'team:av')).toBeNull();
		await settings({ teamChat: true, chatVoice: true });
		expect(await voiceAccess(db, { ...env, REALTIME_SFU_TOKEN: '' }, sam, 'team:av')).toBeNull();
		expect(await voiceAccess(db, env, sam, 'team:av')).not.toBeNull();
	});

	it('follows the room: a team room for its team, Leaders for leaders, never a custom room or thread', async () => {
		expect(await voiceAccess(db, env, alex, 'team:av')).toBeNull();
		expect(await voiceAccess(db, env, sam, 'leaders')).toBeNull();
		expect(
			await voiceAccess(db, env, viewer('Jordan', ['volunteer', 'coordinator']), 'leaders')
		).not.toBeNull();
		expect(await voiceAccess(db, env, sam, 'thread:shoot:sh1')).toBeNull();
		expect(await voiceAccess(db, env, sam, 'nope')).toBeNull();
	});

	it('needs chat.voice: church staff and guests have none', async () => {
		expect(
			await voiceAccess(db, env, viewer('guest:1', ['guest', 'viewer']), 'team:av')
		).toBeNull();
	});

	it('keeps under-18s out while chatMinors is off, exactly as chat does', async () => {
		db.raw.prepare(`INSERT INTO people (rota, sort, status) VALUES ('Sam', 1, 'On rota')`).run();
		expect((await markMinor(db, 'Sam', '2029-03', 'Pat')).ok).toBe(true);
		expect(await voiceAccess(db, env, sam, 'team:av')).toBeNull();
		await settings({ teamChat: true, chatVoice: true, chatMinors: true });
		expect(await voiceAccess(db, env, sam, 'team:av')).not.toBeNull();
	});
});

const offer = 'v=0 offer from the browser';

describe('joining and the session flow', () => {
	it('makes a session, publishes the mic only, and keeps session ids off the page', async () => {
		const r = await voiceJoin(db, env, sam, 'team:av', offer, '0');
		expect(r).toEqual({ ok: true, sdp: 'v=0 answer' });
		expect(sfuCalls.map((c) => `${c.method} ${c.url.replace(/^.*\/apps\/app123/, '')}`)).toEqual([
			'POST /sessions/new',
			'POST /sessions/session0001/tracks/new'
		]);
		expect(sfuCalls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
		expect(sfuCalls[1].body).toEqual({
			sessionDescription: { type: 'offer', sdp: offer },
			tracks: [{ location: 'local', mid: '0', trackName: 'mic' }]
		});
		expect(JSON.stringify(r)).not.toContain('session0001');
		expect((await monthUsage(db)).joins).toBe(1);
	});

	it('lists people by first name and opaque id, only for rooms the viewer may join', async () => {
		await voiceJoin(
			db,
			env,
			viewer('Sam Placeholder', ['volunteer', 'av:member']),
			'team:av',
			offer,
			'0'
		);
		const list = await voiceList(db, env, pat, ['team:av', 'team:creative', 'leaders']);
		expect(Object.keys(list)).toEqual(['team:av']);
		expect(list['team:av']).toHaveLength(1);
		expect(list['team:av'][0]).toMatchObject({ name: 'Sam', muted: false, me: false });
		expect(list['team:av'][0].id).toMatch(/^[a-f0-9]{16}$/);
		expect(JSON.stringify(list)).not.toMatch(/session|Placeholder/);
	});

	it('pulls the others’ mics onto the caller’s own session and maps mids to opaque ids', async () => {
		await voiceJoin(db, env, sam, 'team:av', offer, '0');
		await voiceJoin(db, env, pat, 'team:av', offer, '0');
		sfuCalls = [];
		const r = await voicePull(db, env, pat, 'team:av', []);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.offer).toBe('v=0 offer');
		expect(sfuCalls[0].url).toContain('/sessions/session0002/tracks/new');
		expect(sfuCalls[0].body).toEqual({
			tracks: [{ location: 'remote', sessionId: 'session0001', trackName: 'mic' }]
		});
		const samId = (await voiceList(db, env, pat, ['team:av']))['team:av'].find((p) => !p.me)!.id;
		expect(r.tracks).toEqual([{ mid: '5', id: samId }]);
		// Already have Sam: nothing to ask for.
		sfuCalls = [];
		expect(await voicePull(db, env, pat, 'team:av', [samId])).toEqual({
			ok: true,
			offer: null,
			tracks: []
		});
		expect(sfuCalls).toEqual([]);
	});

	it('refuses a pull from someone not in the call', async () => {
		await voiceJoin(db, env, sam, 'team:av', offer, '0');
		expect(await voicePull(db, env, pat, 'team:av', [])).toEqual({ ok: false });
	});

	it('closes the older connection when the same person joins again', async () => {
		await voiceJoin(db, env, sam, 'team:av', offer, '0');
		sfuCalls = [];
		await voiceJoin(db, env, sam, 'team:av', offer, '0');
		const close = sfuCalls.find((c) => c.url.endsWith('/tracks/close'));
		expect(close?.url).toContain('/sessions/session0001/');
		expect(close?.body).toEqual({ tracks: [{ mid: '0' }], force: true });
	});

	it('leaving forgets the person and stops their mic at the SFU', async () => {
		await voiceJoin(db, env, sam, 'team:av', offer, '0');
		const access = await voiceAccess(db, env, sam, 'team:av');
		for (let i = 0; i < 3; i++) {
			clock += 60_000;
			await voiceBeat(db, env, sam, 'team:av', false, access);
		}
		sfuCalls = [];
		await voiceLeave(db, env, sam, 'team:av');
		expect(rooms['team:av']).toEqual({});
		expect(sfuCalls[0].method).toBe('PUT');
		expect(sfuCalls[0].url).toContain('/sessions/session0001/tracks/close');
		expect((await monthUsage(db)).minutes).toBe(3);
	});

	it('an SFU failure is a calm "failed" and the error never carries the token', async () => {
		sfuFail = true;
		const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(await voiceJoin(db, env, sam, 'team:av', offer, '0')).toEqual({
			ok: false,
			reason: 'failed'
		});
		expect(JSON.stringify(spy.mock.calls)).not.toContain(TOKEN);
		expect(rooms['team:av'] ?? {}).toEqual({});
	});
});

describe('the monthly cap', () => {
	it('counts beats into minutes and rests voice once the month reaches the cap', async () => {
		await settings({ teamChat: true, chatVoice: true, voiceMinutesCap: 5 });
		await voiceJoin(db, env, sam, 'team:av', offer, '0');
		const access = await voiceAccess(db, env, sam, 'team:av');
		clock += 60_000 + 500;
		expect(await voiceBeat(db, env, sam, 'team:av', false, access)).toEqual({ in: true });
		clock += 60_000;
		expect(await voiceBeat(db, env, sam, 'team:av', false, access)).toEqual({ in: true });
		expect((await monthUsage(db)).minutes).toBe(2);
		await addUsage(db, 3, 0);
		clock += 60_000;
		expect(await voiceBeat(db, env, sam, 'team:av', false, access)).toEqual({
			in: false,
			reason: 'resting'
		});
		expect(rooms['team:av']).toEqual({});
		expect(await voiceJoin(db, env, pat, 'team:av', offer, '0')).toEqual({
			ok: false,
			reason: 'resting'
		});
	});

	it('a beat after the door shut (moved off the team) leaves for them', async () => {
		await voiceJoin(db, env, sam, 'team:av', offer, '0');
		expect(await voiceBeat(db, env, sam, 'team:av', false, null)).toEqual({
			in: false,
			reason: 'out'
		});
		expect(rooms['team:av']).toEqual({});
	});

	it('months are church-time calendar months', () => {
		expect(monthOf(new Date('2026-12-01T03:00:00Z'))).toBe('2026-11');
		expect(monthOf(new Date('2026-12-01T06:00:00Z'))).toBe('2026-12');
	});
});

describe('open mic choice', () => {
	it('is the person’s own row, push to talk until they choose', async () => {
		expect(await getOpenMic(db, sam)).toBe(false);
		await setOpenMic(db, sam, true);
		expect(await getOpenMic(db, sam)).toBe(true);
		expect(await getOpenMic(db, pat)).toBe(false);
	});
});
