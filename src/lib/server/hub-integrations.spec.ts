// The hub's outside-service plumbing (README "Hub integrations"): every switch starts off; the
// outbox stores each event once; a producer that throws or a switch that is off never stops the
// rest; the ProPresenter playlist is stored and compared with the order by titles only; and the
// stage message (the bridge's one write) needs its switch and the link, is signed for the bridge,
// is audited by id and length, and never carries the words into the audit log.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { listServices, serviceOn, setService } from './hub-services';
import { storeHubEvents, takeHubEvents, markHubEventsTaken, type Producer } from './hub-events';
import { runHubEvents } from './hub-run';
import { loadedPlaylist, recordBooth, setIntegration } from './booth';
import { producePpChecks } from './pp-checks';
import { clearStage, currentStage, sendStage, stageAvailable } from './stage-message';
import { eventKey, type HubEvent } from '#lib/hub-events.js';
import { checkPlaylist, diffText } from '#lib/pp-playlist.js';
import { ppPlaylist } from '../../../bridge/src/messages.mjs';
import { CommandGate, sign } from '../../../bridge/src/commands.mjs';
import { parseBoothMessage, signCommand, verifyCommand } from '#lib/booth-protocol.js';

const now = new Date('2026-12-06T15:00:00Z');
let db: ReturnType<typeof memoryD1>;
beforeEach(() => {
	db = memoryD1();
});

const ev = (key: string, text = 'A calm line.'): HubEvent => ({
	key,
	kind: 'weather',
	room: 'leaders',
	text,
	at: now.toISOString()
});

describe('service switches', () => {
	it('all start off, switch on and off, and are audited by key only', async () => {
		expect((await listServices(db)).every((s) => !s.enabled)).toBe(true);
		await setService(db, 'weather', true, 'Sam', now);
		expect(await serviceOn(db, 'weather')).toBe(true);
		await setService(db, 'weather', false, 'Sam', now);
		expect(await serviceOn(db, 'weather')).toBe(false);
		const a = db.raw.prepare("SELECT detail FROM audit WHERE action = 'service.switch'").all();
		expect(a).toHaveLength(2);
	});
});

describe('the outbox', () => {
	it('stores a key once, hands it over once and drops badly formed events', async () => {
		const bad = { ...ev('x'), room: 'event' as const }; // an event room needs a subject
		expect(await storeHubEvents(db, [ev('a'), ev('a'), ev('b'), bad, ev('c', '   ')])).toBe(2);
		const open = await takeHubEvents(db);
		expect(open.map((e) => e.key)).toEqual(['a', 'b']);
		await markHubEventsTaken(db, [open[0].id]);
		expect((await takeHubEvents(db)).map((e) => e.key)).toEqual(['b']);
		expect(await storeHubEvents(db, [ev('a')])).toBe(0);
	});

	it('runs only producers whose switch is on, and one that throws does not stop the rest', async () => {
		const calls: string[] = [];
		const boom: Producer = async () => {
			calls.push('boom');
			throw new Error('no');
		};
		const ok: Producer = async () => {
			calls.push('ok');
			return [ev('ok-1')];
		};
		const producers = [
			{ service: 'weather' as const, run: boom },
			{ service: 'monitor' as const, run: ok },
			{ service: 'songSummary' as const, run: ok }
		];
		await setService(db, 'weather', true, 'Sam', now);
		await setService(db, 'monitor', true, 'Sam', now);
		await runHubEvents(db, {}, { now, producers });
		expect(calls).toEqual(['boom', 'ok']);
		expect((await takeHubEvents(db)).map((e) => e.key)).toEqual(['ok-1']);
	});

	it('never throws, even with no switches table content', async () => {
		expect(await runHubEvents(db, {}, { now })).toEqual([]);
	});
});

describe('ProPresenter playlist', () => {
	const sent = (name: string, items: string[]) => ppPlaylist({ connected: true, name, items });

	it('the bridge message passes the hub parser, and slide-like extras do not', () => {
		const m = sent('Sunday', ['Opening Song', 'Closing Hymn']);
		expect(parseBoothMessage(m)).toEqual(m);
		expect(parseBoothMessage({ ...m, lyrics: 'words' })).toBeNull();
		expect(parseBoothMessage({ ...m, items: ['a'.repeat(81)] })).toBeNull();
		expect(parseBoothMessage({ ...m, items: Array(41).fill('x') })).toBeNull();
	});

	it('is stored only while the link is on, and read back as titles', async () => {
		await recordBooth(db, [sent('Sunday', ['One'])], now);
		expect(await loadedPlaylist(db)).toBeNull();
		await setIntegration(db, 'propresenter', true, 'Sam', now);
		await recordBooth(db, [sent('Sunday', ['One', 'Two'])], now);
		expect(await loadedPlaylist(db)).toMatchObject({ name: 'Sunday', items: ['One', 'Two'] });
		await recordBooth(db, [ppPlaylist({ connected: false })], now);
		expect(await loadedPlaylist(db)).toBeNull();
	});

	it('names what is missing and what is extra, by title', () => {
		const c = checkPlaylist(
			['Great Is Thy Faithfulness', 'Spare Song'],
			[{ title: 'Hymn 12', detail: 'Great is thy faithfulness' }, { title: 'Offertory' }]
		);
		expect(c.matched).toBe(1);
		expect(c.missing).toEqual(['Offertory']);
		expect(c.extra).toEqual(['Spare Song']);
		expect(diffText(c)).toContain('Offertory');
		expect(diffText({ missing: [], extra: [], matched: 2 })).toBe('');
	});

	it('the producer says it is loaded once, and makes no diff line without a read order', async () => {
		await setIntegration(db, 'propresenter', true, 'Sam', now);
		await recordBooth(db, [sent('Sunday', ['One'])], now);
		const run = () => producePpChecks({ db, env: {}, now, fetch: fetch });
		const first = await run();
		expect(first.map((e) => e.kind)).toEqual(['pp-playlist-loaded']);
		expect(first[0].text).toContain('"Sunday"');
		expect((await run())[0].key).toBe(first[0].key);
	});
});

describe('stage message', () => {
	const realtime = (reached = 1) => {
		const asked: { url: string; body: Record<string, unknown>; auth: string | null }[] = [];
		return {
			asked,
			env: {
				NOTIFY_SECRET: 'shh',
				REALTIME: {
					fetch: async (url: string, init: RequestInit) => {
						asked.push({
							url,
							body: JSON.parse(String(init.body)),
							auth: new Headers(init.headers).get('authorization')
						});
						return Response.json({ sent: reached });
					}
				}
			}
		};
	};
	const turnOn = async () => {
		await setService(db, 'stageMessage', true, 'Sam', now);
		await setIntegration(db, 'propresenter', true, 'Sam', now);
	};
	const later = (s: number) => new Date(now.getTime() + s * 1000);

	it('is off by default and needs both the switch and the ProPresenter link', async () => {
		const r = realtime();
		expect(await stageAvailable(db)).toBe(false);
		expect(await sendStage(db, r.env, 'Sam', 'Hello', now)).toEqual({ ok: false, reason: 'off' });
		await setService(db, 'stageMessage', true, 'Sam', now);
		expect(await stageAvailable(db)).toBe(false);
		expect(r.asked).toEqual([]);
	});

	it('sends a clean line to the sidecar, remembers it, audits id and length only, then clears', async () => {
		await turnOn();
		const r = realtime();
		const res = await sendStage(db, r.env, 'Sam', '  Please   take your seats ', now);
		expect(res).toEqual({ ok: true, sent: true });
		expect(r.asked[0]).toMatchObject({
			url: 'https://realtime/booth/command',
			auth: 'Bearer shh',
			body: { op: 'stage', text: 'Please take your seats' }
		});
		expect((await currentStage(db))?.text).toBe('Please take your seats');
		const audit = db.raw.prepare("SELECT detail FROM audit WHERE action = 'stage.send'").all();
		expect(JSON.stringify(audit)).not.toContain('seats');
		expect(JSON.stringify(audit)).toContain('length\\":22');
		expect(await clearStage(db, r.env, 'Sam', later(10))).toEqual({ ok: true, sent: true });
		expect(r.asked[1].body).toMatchObject({ op: 'stage-clear', text: '' });
		expect(await currentStage(db)).toBeNull();
	});

	it('refuses odd text, a second send too soon, and says so when no bridge is connected', async () => {
		await turnOn();
		const r = realtime(0);
		for (const bad of ['', '   ', 'x'.repeat(121), 'two\nlines'])
			expect(await sendStage(db, r.env, 'Sam', bad, now)).toEqual({
				ok: false,
				reason: 'bad-text'
			});
		expect(r.asked).toEqual([]);
		expect(await sendStage(db, r.env, 'Sam', 'Hello', now)).toEqual({ ok: true, sent: false });
		expect(await currentStage(db)).toBeNull();
		expect(await sendStage(db, r.env, 'Sam', 'Again', later(1))).toEqual({
			ok: false,
			reason: 'too-fast'
		});
	});
});

describe('the signed command, hub and bridge', () => {
	const secret = 'bridge-secret';
	const at = 1_800_000_000_000;

	it('what the sidecar signs, the hub check and the bridge gate both accept, once', async () => {
		const c = (await signCommand(secret, 'stage', 'abc12345', 'Hello', at))!;
		expect(await verifyCommand(secret, c, at + 1000)).toEqual(c);
		const gate = new CommandGate(secret, { now: () => at + 1000 });
		expect(gate.accept(c)).toEqual({ op: 'stage', text: 'Hello' });
		expect(gate.accept(c)).toBeNull(); // a replay does nothing
		expect(sign(secret, c)).toBe(c.sig); // both ends sign the same text
	});

	it('refuses a wrong secret, an edited word, an old command and extra keys', async () => {
		const c = (await signCommand(secret, 'stage', 'abc12345', 'Hello', at))!;
		const gate = () => new CommandGate(secret, { now: () => at });
		expect(new CommandGate('other', { now: () => at }).accept(c)).toBeNull();
		expect(gate().accept({ ...c, text: 'Hello!' })).toBeNull();
		expect(gate().accept({ ...c, at: at - 61_000 })).toBeNull();
		expect(await verifyCommand(secret, c, at + 61_000)).toBeNull();
		expect(gate().accept({ ...c, extra: 1 })).toBeNull();
		expect(gate().accept({ ...c, op: 'obs-start' })).toBeNull();
		expect(await signCommand(secret, 'stage', 'abc12345', 'x'.repeat(121), at)).toBeNull();
		const clear = (await signCommand(secret, 'stage-clear', 'clear123', 'ignored', at))!;
		expect(clear.text).toBe('');
		expect(gate().accept(clear)).toEqual({ op: 'stage-clear', text: '' });
	});
});

describe('event keys', () => {
	it('are stable and carry no spaces', () => {
		expect(eventKey('weather', 'e 1', '2026-12-06')).toBe('weather:e-1:2026-12-06');
	});
});
