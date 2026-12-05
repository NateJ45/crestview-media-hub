// The bridge's own tests: `npm test` in bridge/ (node --test). No gear: the X32 is a fake OSC
// server on localhost, ProPresenter a fake HTTP server, OBS the protocol state machine.
// The hub's src/lib/booth-bridge.spec.ts runs these messages through the hub's own parser too.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import http from 'node:http';
import { decodeOsc, encodeOsc } from '../src/osc.mjs';
import { cleanText, obsStatus, ppStatus, x32Status } from '../src/messages.mjs';
import { ObsSession, obsAuth, OBS_READ_REQUESTS } from '../src/adapters/obs.mjs';
import {
	ChunkSplitter,
	presentationName,
	ProPresenterAdapter
} from '../src/adapters/propresenter.mjs';
import { X32Adapter, X32Session } from '../src/adapters/x32.mjs';
import { Reporter } from '../src/hub.mjs';

test('OSC round trip: address, int, float and string', () => {
	const buf = encodeOsc('/ch/01/mix/on', [
		{ type: 'i', value: 1 },
		{ type: 'f', value: 0.5 },
		{ type: 's', value: 'Sunday' }
	]);
	assert.equal(buf.length % 4, 0);
	assert.deepEqual(decodeOsc(buf), { address: '/ch/01/mix/on', args: [1, 0.5, 'Sunday'] });
	assert.deepEqual(decodeOsc(encodeOsc('/info')), { address: '/info', args: [] });
	assert.throws(() => decodeOsc(Buffer.from('nope\0\0\0\0')));
});

test('a query carries no value, so the X32 adapter cannot change the desk', () => {
	const s = new X32Session(4);
	for (const a of s.queries()) assert.deepEqual(decodeOsc(encodeOsc(a)).args, []);
});

test('text is cut to 80 printable characters', () => {
	assert.equal(cleanText('a\nb\u0007c'), 'a b c');
	assert.equal(cleanText('x'.repeat(200)).length, 80);
	assert.equal(cleanText(42), '');
});

test('a status that is not connected says nothing else', () => {
	assert.deepEqual(obsStatus({ connected: false, streaming: true, recording: true, dropped: 9 }), {
		type: 'obs.status',
		connected: false,
		streaming: false,
		recording: false,
		dropped: 0
	});
	assert.equal(ppStatus({ connected: false, presentation: 'Sermon' }).presentation, '');
	assert.equal(x32Status({ connected: false, scene: 'A', pastorMic: 'on' }).pastorMic, 'unknown');
});

test('obs-websocket 5 authentication matches the documented recipe', () => {
	// base64(sha256(base64(sha256(password + salt)) + challenge)), checked by hand once.
	const a = obsAuth(
		'supersecretpassword',
		'lM1GncleQOaCu9lT1yeUZhFYnqhsLLP1G5lAGo3ixaI=',
		'+IxH4CnCiqpX1rM9scsNynZzbOe4KhDeYcTNS3PDaeY='
	);
	assert.equal(a, '1Ct943GAT+6YQUUX47Ia/ncufilbe6+oD6lY+5kaCu4=');
});

test('OBS session: hello, identify, then only read requests; start, drops, stop', () => {
	let t = 0;
	const s = new ObsSession('pw', () => t);
	const hello = s.handle({
		op: 0,
		d: { rpcVersion: 1, authentication: { salt: 'a', challenge: 'b' } }
	});
	assert.equal(hello.send[0].op, 1);
	assert.equal(typeof hello.send[0].d.authentication, 'string');
	const ident = s.handle({ op: 2, d: {} });
	assert.ok(ident.send.every((f) => OBS_READ_REQUESTS.includes(f.d.requestType)));
	assert.throws(() => s.request('StartStream'));
	assert.equal(s.status().connected, true);

	const start = s.handle({
		op: 5,
		d: {
			eventType: 'StreamStateChanged',
			eventData: { outputActive: true, outputState: 'OBS_WEBSOCKET_OUTPUT_STARTED' }
		}
	});
	assert.deepEqual(start.events, [{ type: 'obs.event', event: 'stream-start', n: 0 }]);

	t = 70_000;
	const poll = (skipped) =>
		s.handle({
			op: 7,
			d: {
				requestType: 'GetStreamStatus',
				requestStatus: { result: true },
				responseData: { outputActive: true, outputSkippedFrames: skipped }
			}
		});
	assert.deepEqual(poll(30).events, [{ type: 'obs.event', event: 'drop', n: 30 }]);
	t = 80_000;
	assert.deepEqual(poll(40).events, [], 'at most one drop event a minute');
	t = 140_000;
	assert.deepEqual(poll(45).events, [{ type: 'obs.event', event: 'drop', n: 15 }]);
	assert.equal(s.status().dropped, 45);

	const stop = s.handle({
		op: 5,
		d: { eventType: 'StreamStateChanged', eventData: { outputActive: false } }
	});
	assert.deepEqual(stop.events, [{ type: 'obs.event', event: 'stream-stop', n: 0 }]);
	s.lost();
	assert.equal(s.status().connected, false);
});

test('ProPresenter: only the title is taken from an update', () => {
	const update = {
		presentation: {
			id: { name: 'Sermon', uuid: 'x' },
			groups: [{ slides: [{ text: 'secret words' }] }]
		}
	};
	assert.equal(presentationName(update), 'Sermon');
	assert.equal(presentationName({ presentation: null }), '');
	const split = new ChunkSplitter();
	assert.deepEqual(split.push('{"a":1}\r\n\r\n{"b"'), [{ a: 1 }]);
	assert.deepEqual(split.push(':2}\r\n\r\n'), [{ b: 2 }]);
});

test('ProPresenter adapter against a fake streaming server', async () => {
	const srv = http.createServer((req, res) => {
		assert.equal(req.method, 'GET');
		res.writeHead(200, { 'content-type': 'application/json' });
		res.write(
			JSON.stringify({
				presentation: { id: { name: 'Welcome' }, groups: [{ name: 'lyrics here' }] }
			}) + '\r\n\r\n'
		);
		setTimeout(() => {
			res.write(JSON.stringify({ presentation: { id: { name: 'Sermon' } } }) + '\r\n\r\n');
		}, 30);
	});
	await new Promise((r) => srv.listen(0, '127.0.0.1', r));
	const seen = [];
	const pp = new ProPresenterAdapter(
		{ url: `http://127.0.0.1:${srv.address().port}` },
		{ report: (m) => seen.push(m) }
	);
	pp.start();
	await new Promise((r) => setTimeout(r, 200));
	pp.stop();
	srv.closeAllConnections();
	srv.close();
	const titles = seen.filter((m) => m.connected).map((m) => m.presentation);
	assert.ok(titles.includes('Welcome') && titles.includes('Sermon'), JSON.stringify(seen));
	assert.ok(!JSON.stringify(seen).includes('lyrics'));
});

test('X32 adapter against a fake desk on localhost (the emulator stands in the same way)', async () => {
	const desk = dgram.createSocket('udp4');
	const asked = [];
	desk.on('message', (buf, from) => {
		const { address, args } = decodeOsc(buf);
		asked.push({ address, args });
		const reply = (a, v) => desk.send(encodeOsc(a, v), from.port, from.address);
		if (address === '/info')
			reply('/info', [
				{ type: 's', value: 'V2.07' },
				{ type: 's', value: 'emulator' },
				{ type: 's', value: 'X32' },
				{ type: 's', value: '4.06' }
			]);
		if (address === '/-show/prepos/current') reply(address, [{ type: 'i', value: 3 }]);
		if (address === '/-show/showfile/scene/003/name')
			reply(address, [{ type: 's', value: 'Sunday 9:30' }]);
		if (address === '/ch/04/mix/on') reply(address, [{ type: 'i', value: 0 }]);
	});
	await new Promise((r) => desk.bind(0, '127.0.0.1', r));
	const seen = [];
	const x = new X32Adapter(
		{ host: '127.0.0.1', port: desk.address().port, pastorChannel: 4 },
		{ report: (m) => seen.push(m) }
	);
	x.start();
	await new Promise((r) => setTimeout(r, 300));
	x.stop();
	desk.close();
	assert.deepEqual(seen.at(-1), {
		type: 'x32.status',
		connected: true,
		scene: 'Sunday 9:30',
		pastorMic: 'muted'
	});
	assert.ok(
		asked.every((m) => m.args.length === 0),
		'every message to the desk is a query'
	);
});

test('Reporter sends a status on change and not twice', () => {
	const sent = [];
	const r = new Reporter((m) => sent.push(m), 1e9);
	r.report({ type: 'pp.status', connected: true, presentation: 'A' });
	r.report({ type: 'pp.status', connected: true, presentation: 'A' });
	r.report({ type: 'pp.status', connected: true, presentation: 'B' });
	r.stop();
	assert.equal(sent.length, 2);
});

// ---- Hub commands and the playlist (the stage message is the bridge's one write) ----
import { CommandGate, sign } from '../src/commands.mjs';
import { activePlaylistRef, playlistTitles } from '../src/adapters/propresenter.mjs';
import { ppPlaylist } from '../src/messages.mjs';

const AT = 1_800_000_000_000;
const signed = (secret, op, text, id = 'cmd12345') => {
	const c = { type: 'cmd', op, id, text, at: AT };
	return { ...c, sig: sign(secret, c) };
};

test('a stage command needs the right signature, is used once and expires', () => {
	const gate = new CommandGate('s3cret', { now: () => AT + 5000 });
	assert.equal(
		new CommandGate('wrong', { now: () => AT }).accept(signed('s3cret', 'stage', 'Hi')),
		null
	);
	assert.deepEqual(gate.accept(signed('s3cret', 'stage', 'Hi')), { op: 'stage', text: 'Hi' });
	assert.equal(gate.accept(signed('s3cret', 'stage', 'Hi')), null);
	const old = new CommandGate('s3cret', { now: () => AT + 61_000 });
	assert.equal(old.accept(signed('s3cret', 'stage', 'Hi', 'other123')), null);
	assert.equal(gate.accept({ ...signed('s3cret', 'stage', 'Hi', 'third123'), op: 'record' }), null);
});

test('the stage message is a write only when the config allows it, and is the only write', async () => {
	const calls = [];
	const fetchImpl = async (url, init = {}) => {
		calls.push([init.method ?? 'GET', url]);
		return { ok: true, status: 200 };
	};
	const off = new ProPresenterAdapter({ url: 'http://pp.test' }, { report() {}, fetchImpl });
	assert.equal(await off.stage('stage', 'Hello'), false);
	assert.deepEqual(calls, []);
	const on = new ProPresenterAdapter(
		{ url: 'http://pp.test', allowStageMessage: true },
		{ report() {}, fetchImpl }
	);
	assert.equal(await on.stage('stage', 'Hello'), true);
	assert.equal(await on.stage('stage-clear', ''), true);
	assert.deepEqual(calls, [
		['PUT', 'http://pp.test/v1/stage/message'],
		['DELETE', 'http://pp.test/v1/stage/message']
	]);
});

test('the playlist message carries titles only, cut and capped', () => {
	assert.deepEqual(ppPlaylist({ connected: false, name: 'x', items: ['a'] }), {
		type: 'pp.playlist',
		connected: false,
		name: '',
		items: []
	});
	const m = ppPlaylist({
		connected: true,
		name: 'Sunday',
		items: ['One', '', 'x'.repeat(200), ...Array(50).fill('y')]
	});
	assert.equal(m.items.length, 40);
	assert.equal(m.items[1].length, 80);
	assert.deepEqual(
		activePlaylistRef({ presentation: { playlist: { id: { uuid: 'u1', name: 'Sunday' } } } }),
		{ uuid: 'u1', name: 'Sunday' }
	);
	assert.equal(activePlaylistRef({}), null);
	assert.deepEqual(
		playlistTitles({
			items: [
				{ id: { name: 'Song One' }, type: 'presentation', text: 'secret lyrics' },
				{ id: { name: 'Header' }, type: 'header' }
			]
		}),
		['Song One']
	);
});
