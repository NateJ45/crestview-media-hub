// crestview-hub-realtime: the Media hub's live layer.
//
//   GET  /ws      WebSocket for app screens. Sends {type:"hello",version} on connect and
//                 {type:"changed",version} whenever the rota changes. Text "ping" gets "pong"
//                 without waking the Durable Object.
//   POST /notify  {version}, Bearer NOTIFY_SECRET. Called by the hub app (service binding)
//                 after it writes a new snapshot to D1.
//   cron */5      Calls the hub app's /api/pull, in case a Sheet hook was missed.

import { DurableObject } from 'cloudflare:workers';

interface Env {
	ROOM: DurableObjectNamespace<RotaRoom>;
	APP: Fetcher;
	NOTIFY_SECRET: string;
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
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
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
		if (url.pathname === '/') return new Response('crestview-hub-realtime', { status: 200 });
		return new Response('Not found', { status: 404 });
	},

	async scheduled(_controller, env, ctx): Promise<void> {
		ctx.waitUntil(
			env.APP.fetch('https://hub/api/pull', {
				method: 'POST',
				// application/json: SvelteKit refuses cross-site POSTs with no or a form content type.
				headers: {
					authorization: `Bearer ${env.NOTIFY_SECRET}`,
					'content-type': 'application/json'
				},
				body: '{}'
			}).then(async (res) => {
				if (!res.ok) console.error('fallback pull failed', res.status, await res.text());
			})
		);
	}
} satisfies ExportedHandler<Env>;
