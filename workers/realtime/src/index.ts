// crestview-hub-realtime: the Media hub's live layer.
//
//   GET  /ws      WebSocket for app screens. Sends {type:"hello",version} on connect and
//                 {type:"changed",version} whenever the rota changes. Text "ping" gets "pong"
//                 without waking the Durable Object. Capped in total and per network
//                 (limits.ts): over a cap the answer is 429 and nothing is opened.
//   POST /notify  {version}, Bearer NOTIFY_SECRET. Called by the hub app (service binding)
//                 after it writes a new snapshot to D1.
//   POST /live    {rev}, Bearer NOTIFY_SECRET. Live Sunday mode: sends {type:"live",rev} to
//                 every open screen. A counter only: /ws has no sign-in, so nothing about a
//                 service ever goes through here; screens ask the hub (/live/state).
//   GET  /chat?ticket=...  WebSocket for ONE team-chat room. The hub mints the ticket (signed with
//                 NOTIFY_SECRET, names the room, lives 2 minutes), so only people the hub let in can
//                 watch the room's counter. Sends {type:"hello"} then {type:"chat",room,rev}.
//   POST /chat    {room, rev}, Bearer NOTIFY_SECRET. The hub says a room changed. A counter only:
//                 no names and no words ever cross the socket (chat.ts).
//   POST /voice   {op, room, ...}, Bearer NOTIFY_SECRET. Voice rooms (voice.ts): the room's ChatRoom
//                 keeps who is in its call (person key, SFU session, mic mid) while they are in it,
//                 and nudges the room's sockets with {type:"voice",room,rev}. Session ids go back
//                 to the hub only; nothing about a call is kept after the last person leaves.
//   POST /voice/list {rooms}, Bearer NOTIFY_SECRET. Who is in each of up to 20 rooms' calls.
//   POST /pull    {force?, who?}, Bearer NOTIFY_SECRET. The hub app's hook asks for a pull.
//   cron */5      Asks for a pull too, in case a Sheet hook was missed.
//   POST /booth/command {op,id,text}, Bearer NOTIFY_SECRET. The hub's stage message (and its clear):
//                 signed with BRIDGE_SECRET and sent down the bridge socket. The bridge's one write.
//   GET  /bridge  The booth bridge's WebSocket (BoothRoom, ./booth.ts), Bearer BRIDGE_SECRET on
//                 the upgrade. Separate from /ws: small checked status messages in, forwarded to
//                 the hub's /api/booth; nothing goes out to app screens from here.
//
// Pulls run in the RotaRoom alarm, not in waitUntil: the Apps Script snapshot takes 10 to
// 20 s, an alarm has minutes of wall time and is retried if it throws, and requests that
// arrive while one is waiting fold into it.

import { DurableObject } from 'cloudflare:workers';
import { admit, ipTag } from './limits';
import { liveMessage } from './messages';
import { TYPING_MIN_GAP_MS, chatNudge, isRoomId, typingFromScreen, verifyChatTicket } from './chat';
import {
	applyVoiceOp,
	parseVoiceOp,
	voiceNudge,
	VOICE_STALE_MS,
	type Members,
	type VoiceOp,
	type VoiceReply
} from './voice';
import { BoothRoom } from './booth';
import { cleanStageText, STAGE_OPS, type StageOp } from '../../../src/lib/booth-protocol';

export { BoothRoom };

interface Env {
	ROOM: DurableObjectNamespace<RotaRoom>;
	CHAT: DurableObjectNamespace<ChatRoom>;
	BOOTH: DurableObjectNamespace<BoothRoom>;
	APP: Fetcher;
	NOTIFY_SECRET: string;
	/** The booth bridge's own secret; unset = /bridge is refused. */
	BRIDGE_SECRET?: string;
}

export class RotaRoom extends DurableObject<Env> {
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		// Heartbeats are answered by the runtime, so idle sockets cost nothing.
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	async fetch(request: Request): Promise<Response> {
		if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
			return new Response('Expected a WebSocket', { status: 426 });
		}
		const tag = await ipTag(request.headers.get('cf-connecting-ip'));
		if (!admit(this.ctx.getWebSockets().length, this.ctx.getWebSockets(tag).length)) {
			return new Response('Too many open screens', { status: 429 });
		}
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server, [tag]);
		const version = (await this.ctx.storage.get<string>('version')) ?? '';
		server.send(JSON.stringify({ type: 'hello', version }));
		return new Response(null, { status: 101, webSocket: client });
	}

	/** RPC from the Worker: remember the version and tell every open screen. */
	async broadcast(version: string): Promise<number> {
		await this.ctx.storage.put('version', version);
		const msg = JSON.stringify({ type: 'changed', version });
		let sent = 0;
		for (const ws of this.ctx.getWebSockets()) {
			try {
				ws.send(msg);
				sent++;
			} catch {
				// Socket already gone; the runtime cleans it up.
			}
		}
		return sent;
	}

	/** RPC: the live run changed. Nothing is stored: D1 in the hub is the truth. */
	async live(message: string): Promise<number> {
		let sent = 0;
		for (const ws of this.ctx.getWebSockets()) {
			try {
				ws.send(message);
				sent++;
			} catch {
				// Socket already gone; the runtime cleans it up.
			}
		}
		return sent;
	}

	/** RPC: queue a pull of the Sheet into the hub app's D1. Folds into any pending one. */
	async requestPull(force: boolean, who: string): Promise<void> {
		const pending = await this.ctx.storage.get<{ force: boolean; who: string }>('pull');
		await this.ctx.storage.put('pull', {
			force: force || !!pending?.force,
			who: pending && !force ? pending.who : who
		});
		if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(Date.now());
	}

	async alarm(): Promise<void> {
		const pending = await this.ctx.storage.get<{ force: boolean; who: string }>('pull');
		if (!pending) return;
		await this.ctx.storage.delete('pull');
		const res = await this.env.APP.fetch('https://hub/api/pull', {
			method: 'POST',
			// application/json: SvelteKit refuses cross-site POSTs with no or a form content type.
			headers: {
				authorization: `Bearer ${this.env.NOTIFY_SECRET}`,
				'content-type': 'application/json'
			},
			body: JSON.stringify(pending)
		});
		if (!res.ok) {
			// Put it back and throw, so the runtime retries the alarm with backoff.
			const again = await this.ctx.storage.get('pull');
			if (!again) await this.ctx.storage.put('pull', pending);
			throw new Error(`pull failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
		}
	}

	async webSocketMessage(): Promise<void> {
		// Screens only listen. Anything other than the auto-answered "ping" is ignored.
	}

	async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
		try {
			ws.close(code, reason);
		} catch {
			// Already closed.
		}
	}
}

/** Sockets one chat room accepts: a room is a team, far under this. */
export const MAX_CHAT_SOCKETS = 300;

/** One chat room's open screens. Stores nothing: D1 in the hub is the truth. */
export class ChatRoom extends DurableObject<Env> {
	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	async fetch(request: Request): Promise<Response> {
		if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
			return new Response('Expected a WebSocket', { status: 426 });
		}
		if (this.ctx.getWebSockets().length >= MAX_CHAT_SOCKETS) {
			return new Response('Too many open screens', { status: 429 });
		}
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		// The room this socket's ticket was minted for (the Worker verified it): the only room a
		// typing signal from this screen may name.
		const room = new URL(request.url).searchParams.get('room');
		server.serializeAttachment({ room: isRoomId(room) ? room : null });
		server.send(JSON.stringify({ type: 'hello' }));
		return new Response(null, { status: 101, webSocket: client });
	}

	/** When each open screen last sent a typing signal (best effort; gone with the isolate). */
	private lastTyping = new WeakMap<WebSocket, number>();

	/**
	 * RPC: one voice op (voice.ts). Members live in this room's storage only while they are in the
	 * call; an alarm drops anyone gone quiet, and the storage is cleared once the call is empty.
	 * Returns the reply for the hub and the minutes that became due (the hub keeps the monthly count).
	 */
	async voice(op: VoiceOp): Promise<{ reply: VoiceReply; minutes: number }> {
		const members = (await this.ctx.storage.get<Members>('voice')) ?? {};
		const r = applyVoiceOp(members, op, Date.now());
		const left = Object.keys(r.members).length;
		const had = Object.keys(members).length;
		if (left) {
			await this.ctx.storage.put({ voice: r.members, vroom: op.room });
			if ((await this.ctx.storage.getAlarm()) === null)
				await this.ctx.storage.setAlarm(Date.now() + VOICE_STALE_MS);
		} else if (had) {
			await this.ctx.storage.delete(['voice', 'vroom']);
		}
		if (r.changed) {
			const rev = ((await this.ctx.storage.get<number>('vrev')) ?? 0) + 1;
			await this.ctx.storage.put('vrev', rev);
			await this.nudge(voiceNudge(op.room, rev));
		}
		return { reply: r.reply, minutes: r.minutes };
	}

	/** Drop members gone quiet; while anyone is still in, look again later. */
	async alarm(): Promise<void> {
		const room = await this.ctx.storage.get<string>('vroom');
		if (!room) return;
		await this.voice({ op: 'list', room });
		if (await this.ctx.storage.get<Members>('voice'))
			await this.ctx.storage.setAlarm(Date.now() + VOICE_STALE_MS);
	}

	/** RPC from the Worker: send the nudge to every open screen of this room. */
	async nudge(message: string): Promise<number> {
		let sent = 0;
		for (const ws of this.ctx.getWebSockets()) {
			try {
				ws.send(message);
				sent++;
			} catch {
				// Socket already gone; the runtime cleans it up.
			}
		}
		return sent;
	}

	async webSocketMessage(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
		// Screens listen. The one thing they may say is {type:'typing', room} for their own room: it
		// goes to every OTHER open screen of the room, with no person in it. All else is ignored.
		const room = (ws.deserializeAttachment() as { room?: string | null } | null)?.room ?? null;
		const message = typingFromScreen(frame, room);
		if (!message) return;
		const now = Date.now();
		if (now - (this.lastTyping.get(ws) ?? 0) < TYPING_MIN_GAP_MS) return;
		this.lastTyping.set(ws, now);
		for (const other of this.ctx.getWebSockets()) {
			if (other === ws) continue;
			try {
				other.send(message);
			} catch {
				// Socket already gone; the runtime cleans it up.
			}
		}
	}

	async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
		try {
			ws.close(code, reason);
		} catch {
			// Already closed.
		}
	}
}

async function bearerMatches(header: string | null, secret: string | undefined) {
	if (!secret || !header?.startsWith('Bearer ')) return false;
	const enc = new TextEncoder();
	const [a, b] = await Promise.all([
		crypto.subtle.digest('SHA-256', enc.encode(header.slice(7))),
		crypto.subtle.digest('SHA-256', enc.encode(secret))
	]);
	const x = new Uint8Array(a);
	const y = new Uint8Array(b);
	let diff = 0;
	for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
	return diff === 0;
}

function room(env: Env) {
	return env.ROOM.get(env.ROOM.idFromName('rota'));
}

export default {
	async fetch(request, env): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname === '/ws') return room(env).fetch(request);
		// A mail app's one-click unsubscribe is a form POST with no Origin, which the hub's SvelteKit
		// refuses, so it lands here and goes on as JSON. The hub checks the signed token.
		const stop = /^\/unsubscribe\/([\w-]+\.[\w-]+)$/.exec(url.pathname);
		if (stop && stop[1].length <= 600) {
			if (request.method === 'POST')
				return env.APP.fetch('https://hub/api/unsubscribe', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ token: stop[1] })
				});
			return env.APP.fetch(`https://hub/api/unsubscribe?token=${stop[1]}`, { redirect: 'manual' });
		}
		if (url.pathname === '/bridge') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.BRIDGE_SECRET)))
				return new Response('Unauthorized', { status: 401 });
			return env.BOOTH.get(env.BOOTH.idFromName('booth')).fetch(request);
		}
		if (url.pathname === '/booth/command' && request.method === 'POST') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
				return new Response('Unauthorized', { status: 401 });
			}
			const b = (await request.json().catch(() => null)) as {
				op?: unknown;
				id?: unknown;
				text?: unknown;
			} | null;
			// Checked here and again when signed: only a stage message or its clear, short plain text.
			if (
				!b ||
				!STAGE_OPS.includes(b.op as StageOp) ||
				typeof b.id !== 'string' ||
				typeof b.text !== 'string' ||
				(b.op === 'stage' ? cleanStageText(b.text) === null : b.text !== '')
			)
				return new Response('Bad request', { status: 400 });
			const sent = await env.BOOTH.get(env.BOOTH.idFromName('booth')).command(
				b.op as StageOp,
				b.id,
				b.text
			);
			return Response.json({ sent });
		}
		if (url.pathname === '/chat' && request.method === 'GET') {
			// No ticket, a bad one or an old one: nothing is opened and the answer never says which.
			const t = await verifyChatTicket(env.NOTIFY_SECRET, url.searchParams.get('ticket') ?? '');
			if (!t.ok) return new Response('Not allowed', { status: 403 });
			// The room travels to the screen's socket as a query value only the Worker sets.
			const to = new URL(request.url);
			to.searchParams.delete('ticket');
			to.searchParams.set('room', t.room);
			return env.CHAT.get(env.CHAT.idFromName(t.room)).fetch(new Request(to, request));
		}
		if (url.pathname === '/chat' && request.method === 'POST') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
				return new Response('Unauthorized', { status: 401 });
			}
			const body = await request.json().catch(() => null);
			const message = chatNudge(body);
			if (!message) return new Response('Bad request', { status: 400 });
			const room = (body as { room: string }).room;
			return Response.json({ sent: await env.CHAT.get(env.CHAT.idFromName(room)).nudge(message) });
		}
		if (url.pathname === '/voice' && request.method === 'POST') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
				return new Response('Unauthorized', { status: 401 });
			}
			const op = parseVoiceOp(await request.json().catch(() => null));
			if (!op) return new Response('Bad request', { status: 400 });
			return Response.json(await env.CHAT.get(env.CHAT.idFromName(op.room)).voice(op));
		}
		if (url.pathname === '/voice/list' && request.method === 'POST') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
				return new Response('Unauthorized', { status: 401 });
			}
			const body = (await request.json().catch(() => null)) as { rooms?: unknown } | null;
			const rooms = Array.isArray(body?.rooms) ? body.rooms.filter(isRoomId).slice(0, 20) : [];
			const out: Record<string, unknown> = {};
			await Promise.all(
				rooms.map(async (r) => {
					const res = await env.CHAT.get(env.CHAT.idFromName(r)).voice({ op: 'list', room: r });
					out[r] = res.reply;
				})
			);
			return Response.json({ rooms: out });
		}
		if (url.pathname === '/notify' && request.method === 'POST') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
				return new Response('Unauthorized', { status: 401 });
			}
			const body = (await request.json().catch(() => null)) as { version?: unknown } | null;
			if (!body || typeof body.version !== 'string' || body.version.length > 200) {
				return new Response('Bad request', { status: 400 });
			}
			const sent = await room(env).broadcast(body.version);
			return Response.json({ sent });
		}
		if (url.pathname === '/live' && request.method === 'POST') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
				return new Response('Unauthorized', { status: 401 });
			}
			const message = liveMessage(await request.json().catch(() => null));
			if (!message) return new Response('Bad request', { status: 400 });
			return Response.json({ sent: await room(env).live(message) });
		}
		if (url.pathname === '/pull' && request.method === 'POST') {
			if (!(await bearerMatches(request.headers.get('authorization'), env.NOTIFY_SECRET))) {
				return new Response('Unauthorized', { status: 401 });
			}
			const body = (await request.json().catch(() => ({}))) as { force?: unknown; who?: unknown };
			const who = typeof body.who === 'string' ? body.who.slice(0, 40) : 'app';
			await room(env).requestPull(body.force === true, who);
			return new Response(null, { status: 202 });
		}
		if (url.pathname === '/') return new Response('crestview-hub-realtime', { status: 200 });
		return new Response('Not found', { status: 404 });
	},

	async scheduled(_controller, env): Promise<void> {
		await room(env).requestPull(false, 'cron');
	}
} satisfies ExportedHandler<Env>;
