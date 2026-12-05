// BoothRoom: the booth bridge's one signed WebSocket (docs/REFERENCE.md "Booth bridge"). Kept apart from
// RotaRoom and its public /ws counter: the Worker lets a socket in here only with the bridge's
// own secret (BRIDGE_SECRET), and app screens never connect to it.
//
// The bridge on the booth PC sends small status messages (obs.status, pp.status, x32.status,
// obs.event). Each frame is checked by parseBoothFrame (the hub's own src/lib/booth-protocol.ts):
// anything that is not exactly a known shape is refused and never stored or forwarded, so slide
// words, lyrics, audio, levels and names cannot ride along. What passes is forwarded to the hub
// (POST /api/booth, NOTIFY_SECRET), which keeps the latest state and the timeline in D1. A status
// that has not changed is forwarded at most once a minute (the "last heard from" beat).
//
// One bridge at a time: a new connection closes the old one. Forwards that fail wait in storage
// and are tried again by the alarm, so a stream start is not lost while the hub restarts.

import { DurableObject } from 'cloudflare:workers';
import {
	parseBoothFrame,
	shouldForward,
	signCommand,
	type BoothMessage,
	type StageOp
} from '../../../src/lib/booth-protocol';

interface BoothEnv {
	APP: Fetcher;
	NOTIFY_SECRET: string;
	/** Signs the stage message commands the hub sends down to the bridge. */
	BRIDGE_SECRET?: string;
}

/** Messages waiting for the hub, at most (oldest dropped first). */
const QUEUE_MAX = 50;
const RETRY_MS = 30_000;

export class BoothRoom extends DurableObject<BoothEnv> {
	constructor(ctx: DurableObjectState, env: BoothEnv) {
		super(ctx, env);
		ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
	}

	async fetch(request: Request): Promise<Response> {
		if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket')
			return new Response('Expected a WebSocket', { status: 426 });
		for (const old of this.ctx.getWebSockets()) {
			try {
				old.close(4000, 'Another bridge connected');
			} catch {
				// Already gone.
			}
		}
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		server.send(JSON.stringify({ type: 'hello' }));
		return new Response(null, { status: 101, webSocket: client });
	}

	async webSocketMessage(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
		const m = parseBoothFrame(frame);
		if (!m) {
			// Tell the bridge so its log says why; the frame itself is not kept.
			try {
				ws.send(JSON.stringify({ type: 'refused' }));
			} catch {
				// Gone.
			}
			return;
		}
		const now = Date.now();
		const key = `last:${m.type}`;
		const last = await this.ctx.storage.get<{ json: string; at: number }>(key);
		if (!shouldForward(m, last, now)) return;
		if (m.type !== 'obs.event')
			await this.ctx.storage.put(key, { json: JSON.stringify(m), at: now });
		const queue = (await this.ctx.storage.get<BoothMessage[]>('queue')) ?? [];
		queue.push(m);
		await this.ctx.storage.put('queue', queue.slice(-QUEUE_MAX));
		await this.flush();
	}

	/**
	 * RPC from the Worker: pass one signed stage command (the bridge's only write) down to the
	 * connected bridge. Returns how many sockets it reached (0 = no bridge connected). The hub
	 * sends only a checked op, id and text; this signs it with the bridge secret, and the bridge
	 * verifies that again and applies its own config switch.
	 */
	async command(op: StageOp, id: string, text: string): Promise<number> {
		const secret = this.env.BRIDGE_SECRET;
		if (!secret) return 0;
		const c = await signCommand(secret, op, id, text, Date.now());
		if (!c) return 0;
		let sent = 0;
		for (const ws of this.ctx.getWebSockets()) {
			try {
				ws.send(JSON.stringify(c));
				sent++;
			} catch {
				// Gone.
			}
		}
		return sent;
	}

	/** Pass everything waiting to the hub; on failure keep it and try again soon. */
	async flush(): Promise<void> {
		const queue = (await this.ctx.storage.get<BoothMessage[]>('queue')) ?? [];
		if (!queue.length) return;
		try {
			const res = await this.env.APP.fetch('https://hub/api/booth', {
				method: 'POST',
				headers: {
					authorization: `Bearer ${this.env.NOTIFY_SECRET}`,
					'content-type': 'application/json'
				},
				body: JSON.stringify({ messages: queue.slice(0, 20) })
			});
			if (!res.ok) throw new Error(`booth forward ${res.status}`);
			const rest = ((await this.ctx.storage.get<BoothMessage[]>('queue')) ?? []).slice(
				Math.min(queue.length, 20)
			);
			await this.ctx.storage.put('queue', rest);
			if (rest.length) await this.ctx.storage.setAlarm(Date.now() + 1000);
		} catch (e) {
			console.error('booth forward failed', e);
			if ((await this.ctx.storage.getAlarm()) === null)
				await this.ctx.storage.setAlarm(Date.now() + RETRY_MS);
		}
	}

	async alarm(): Promise<void> {
		await this.flush();
	}

	async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
		try {
			ws.close(code, reason);
		} catch {
			// Already closed.
		}
	}
}
