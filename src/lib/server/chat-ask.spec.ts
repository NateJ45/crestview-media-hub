// Team chat, step 5: "Ask the leaders" and pictures (docs/CHAT-PLAN.md). An ask is read by its
// asker and every chat leader, never another volunteer, never an under-18 while chatMinors is off;
// search tokens follow the same door. A picture loses its location, is served only through the
// room's door, and a hidden or taken-down message hides its picture from everyone but leaders.
// Placeholder names and a placeholder picture only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { ASK_LABEL, pictureAlt, roomLabel } from '#lib/chat.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { gpsJpeg } from './gps-jpeg.testutil';
import {
	accessForRoom,
	asksForQueue,
	chatIndexRows,
	chatPicture,
	chatSearchTokens,
	findAskRoom,
	listRooms,
	mayPostPictures,
	openAskRoom,
	postMessage,
	readMessages,
	setHidden,
	takeDown,
	type ChatViewer,
	type OkAccess
} from './chat';
import { saveHubSettings } from './hub-settings';
import { markMinor, saveConsent } from './minors';
import { hasLocation } from './strip-location';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam', ['volunteer', 'av:member']);
const pat = v('Pat', ['volunteer', 'av:member']);
const jordan = v('Jordan', ['volunteer', 'coordinator']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Jordan');
}

function fakeBucket() {
	const store = new Map<string, Uint8Array>();
	const bucket = {
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			const b = store.get(key);
			return b ? { body: new Blob([new Uint8Array(b)]).stream() } : null;
		},
		async delete(key: string) {
			store.delete(key);
		}
	} as unknown as R2Bucket;
	return { bucket, store };
}

async function ask(asker: ChatViewer, words = 'A question about Sunday') {
	const id = await openAskRoom(db, asker);
	if (!id) throw new Error('no ask room');
	const a = await accessForRoom(db, asker, id);
	if (!a.ok) throw new Error('refused');
	const r = await postMessage(db, asker, a as OkAccess, words);
	expect(r.ok).toBe(true);
	return id;
}

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
});

describe('Ask the leaders', () => {
	it('is read by the asker and every leader, never another volunteer', async () => {
		const id = await ask(sam);
		expect(id).toMatch(/^ask:[a-f0-9]{12}$/);
		const mine = await accessForRoom(db, sam, id);
		expect(mine.ok && mine.mayPost).toBe(true);
		expect(mine.ok && roomLabel(mine)).toBe(ASK_LABEL);
		const lead = await accessForRoom(db, jordan, id);
		expect(lead.ok && lead.mayPost).toBe(true);
		expect(lead.ok && roomLabel(lead)).toBe('Sam asked the leaders');
		expect((await accessForRoom(db, pat, id)).ok).toBe(false);
	});

	it('gives one thread per asker, made only by a POST', async () => {
		expect(await findAskRoom(db, sam)).toBeNull();
		const first = await ask(sam);
		expect(await openAskRoom(db, sam)).toBe(first);
		expect(await findAskRoom(db, sam)).toBe(first);
		// A leader answers asks; a leader never opens one of their own.
		expect(await openAskRoom(db, jordan)).toBeNull();
	});

	it('keeps under-18s out while chatMinors is off', async () => {
		db.raw.prepare(`INSERT INTO people (rota, sort, status) VALUES ('Sam', 1, 'On rota')`).run();
		expect((await markMinor(db, 'Sam', '2028-03', 'Pat')).ok).toBe(true);
		expect(await openAskRoom(db, sam)).toBeNull();
		await settings({ teamChat: true, chatMinors: true });
		expect(await openAskRoom(db, sam)).not.toBeNull();
	});

	it('lists the asks for leaders and only your own for you', async () => {
		const samAsk = await ask(sam);
		const patAsk = await ask(pat);
		const forSam = await listRooms(db, sam);
		const forJordan = await listRooms(db, jordan);
		const ids = (l: typeof forSam) => (l?.rooms ?? []).map((r) => r.id);
		// The bell's plain list (no unread counts) opens exactly the same doors.
		for (const v of [sam, pat, jordan])
			expect(ids(await listRooms(db, v, undefined, undefined, { counted: false }))).toEqual(
				ids(await listRooms(db, v))
			);
		expect(ids(forSam)).toContain(samAsk);
		expect(ids(forSam)).not.toContain(patAsk);
		expect(ids(forJordan)).toEqual(expect.arrayContaining([samAsk, patAsk]));
		expect(forSam?.mayAsk).toBe(true);
		expect(forJordan?.mayAsk).toBe(false);
	});

	it('puts one Needs you row per thread still waiting on a reply, for leaders only', async () => {
		const id = await ask(sam);
		expect(await asksForQueue(db, pat)).toEqual([]);
		expect((await asksForQueue(db, jordan)).map((r) => [r.room, r.who])).toEqual([[id, 'Sam']]);
		const a = (await accessForRoom(db, jordan, id)) as OkAccess;
		expect((await postMessage(db, jordan, a, 'Thanks, Sam. Happy to help.')).ok).toBe(true);
		expect(await asksForQueue(db, jordan)).toEqual([]);
		await settings({ teamChat: false });
		expect(await asksForQueue(db, jordan)).toEqual([]);
	});

	it('gives search tokens for an ask only to its asker and the leaders', async () => {
		const id = await ask(sam);
		expect(await chatSearchTokens(db, sam)).toContain(`chat:${id}`);
		expect(await chatSearchTokens(db, jordan)).toContain(`chat:${id}`);
		expect(await chatSearchTokens(db, pat)).not.toContain(`chat:${id}`);
	});
});

describe('pictures', () => {
	it('drop their location before R2 and keep out of search', async () => {
		const { bucket, store } = fakeBucket();
		const id = await ask(sam);
		const a = (await accessForRoom(db, sam, id)) as OkAccess;
		const bytes = gpsJpeg();
		expect(hasLocation('image/jpeg', bytes)).toBe(true);
		const r = await postMessage(db, sam, a, '', new Date(), { picture: { bytes, bucket } });
		expect(r.ok).toBe(true);
		const [key] = [...store.keys()];
		expect(key).toMatch(/^chat\/pictures\/p_[a-f0-9]{16}$/);
		expect(hasLocation('image/jpeg', store.get(key)!)).toBe(false);
		const { messages } = await readMessages(db, sam, a);
		const pic = messages.at(-1)?.picture;
		expect(pic?.alt).toBe('Picture from Sam');
		expect(pic?.width).toBe(32);
		// A picture with no words is never a search row.
		expect((await chatIndexRows(db)).some((row) => row.body === '')).toBe(false);
	});

	it('refuse a file that is not a picture', async () => {
		const { bucket, store } = fakeBucket();
		const id = await ask(sam);
		const a = (await accessForRoom(db, sam, id)) as OkAccess;
		const bytes = new TextEncoder().encode('not a picture at all');
		expect(await postMessage(db, sam, a, 'x', new Date(), { picture: { bytes, bucket } })).toEqual({
			ok: false,
			reason: 'picture',
			problem: 'type'
		});
		expect(store.size).toBe(0);
	});

	it('are served through the room door, and hidden ones only to leaders', async () => {
		const { bucket } = fakeBucket();
		const id = await ask(sam);
		const a = (await accessForRoom(db, sam, id)) as OkAccess;
		const r = await postMessage(db, sam, a, 'The cable', new Date(), {
			picture: { bytes: gpsJpeg(), bucket }
		});
		if (!r.ok) throw new Error('not posted');
		const pic = (await readMessages(db, sam, a)).messages.at(-1)?.picture;
		if (!pic) throw new Error('no picture');
		expect(pic.alt).toBe('The cable');
		expect(await chatPicture(db, bucket, sam, pic.id)).not.toBeNull();
		expect(await chatPicture(db, bucket, jordan, pic.id)).not.toBeNull();
		expect(await chatPicture(db, bucket, pat, pic.id)).toBeNull();
		expect((await setHidden(db, jordan, r.id, true)).ok).toBe(true);
		expect(await chatPicture(db, bucket, sam, pic.id)).toBeNull();
		expect(await chatPicture(db, bucket, jordan, pic.id)).not.toBeNull();
		expect((await readMessages(db, sam, a)).messages.at(-1)?.picture ?? null).toBeNull();
	});

	it('taken down by the writer: the team loses the picture too', async () => {
		const { bucket } = fakeBucket();
		const id = await ask(sam);
		const a = (await accessForRoom(db, sam, id)) as OkAccess;
		const r = await postMessage(db, sam, a, '', new Date(), {
			picture: { bytes: gpsJpeg(), bucket }
		});
		if (!r.ok) throw new Error('not posted');
		const pic = (await readMessages(db, sam, a)).messages.at(-1)?.picture;
		expect((await takeDown(db, sam, r.id)).ok).toBe(true);
		expect(await chatPicture(db, bucket, sam, pic!.id)).toBeNull();
		expect(await chatPicture(db, bucket, jordan, pic!.id)).not.toBeNull();
	});

	it('are offered to an under-18 only with a yes to team photos', async () => {
		db.raw.prepare(`INSERT INTO people (rota, sort, status) VALUES ('Sam', 1, 'On rota')`).run();
		expect(await mayPostPictures(db, sam)).toBe(true);
		expect((await markMinor(db, 'Sam', '2028-03', 'Pat')).ok).toBe(true);
		// The team-area rule, as for avatars: a picture button unless "team area" was answered no.
		expect(await mayPostPictures(db, sam)).toBe(true);
		const no = { team: 'no', website: '', social: '', sharing: '' };
		expect((await saveConsent(db, 'Sam', no, 'Pat')).ok).toBe(true);
		expect(await mayPostPictures(db, sam)).toBe(false);
	});

	it('take their alt text from the caption, else the first name', () => {
		expect(pictureAlt('  ', 'Pat')).toBe('Picture from Pat');
		expect(pictureAlt('Desk at pack-down', 'Pat')).toBe('Desk at pack-down');
	});
});
