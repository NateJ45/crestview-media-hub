// Build A1 on the server: the person's chat choices, per-room levels and mutes, drafts (kept per
// person and room, cleared by a send, never deleted), favourite GIFs (taken off, never deleted),
// inline replies (only to a shown message in the same room), alt words and the spoiler on a
// picture, room order (only for those who may manage the room) and "Only leaders" for direct
// messages. Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { gpsJpeg } from './gps-jpeg.testutil';
import {
	accessForRoom,
	chatPrefsOf,
	createRoom,
	draftFor,
	gifFavs,
	listRooms,
	moveRoom,
	openDm,
	postMessage,
	readMessages,
	roomPrefsFor,
	saveChatPrefs,
	saveDraft,
	setGifFav,
	setHidden,
	setRoomPref,
	type ChatViewer,
	type OkAccess
} from './chat';
import { saveHubSettings } from './hub-settings';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const pat = v('Pat Kim', ['volunteer', 'av:member']);
const jordan = v('Jordan Bell', ['volunteer', 'coordinator']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}

function person(rota: string) {
	const email = `${rota.toLowerCase().replace(/\s+/g, '.')}@example.com`;
	db.raw
		.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, 'On rota', ?)`)
		.run(rota, email);
	db.raw
		.prepare(
			`INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
			 VALUES (?, ?, ?, ?, ?, '2026-11-01T00:00:00Z', 'test')`
		)
		.run(rota, rota, 'On rota', email, '');
}

const open = async (who: ChatViewer, room: string) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true, chatDirect: true });
	for (const p of ['Sam Lee', 'Pat Kim', 'Jordan Bell']) person(p);
});

describe('chat choices', () => {
	it('start at the defaults and keep only allowed values', async () => {
		expect((await chatPrefsOf(db, sam.key)).density).toBe('cozy');
		const saved = await saveChatPrefs(db, sam, { density: 'compact', spacing: 'huge' });
		expect(saved?.density).toBe('compact');
		expect(saved?.spacing).toBe('standard');
		expect((await chatPrefsOf(db, sam.key)).density).toBe('compact');
		expect((await chatPrefsOf(db, pat.key)).density).toBe('cozy');
	});
	it('are refused while chat is off', async () => {
		await settings({ teamChat: false });
		expect(await saveChatPrefs(db, sam, { density: 'compact' })).toBeNull();
	});
	it('keep a room level and a mute for that person only', async () => {
		expect(await setRoomPref(db, sam, 'team:av', { level: 'nothing', mute: 'forever' })).toBe(true);
		expect((await roomPrefsFor(db, sam))['team:av']).toEqual({
			level: 'nothing',
			muteUntil: 'forever'
		});
		expect(await roomPrefsFor(db, pat)).toEqual({});
		// Anything but a known level puts the room back on the person's default; the mute stays.
		expect(await setRoomPref(db, sam, 'team:av', { level: 'loud' })).toBe(true);
		expect((await roomPrefsFor(db, sam))['team:av']).toEqual({ level: null, muteUntil: 'forever' });
		expect(await setRoomPref(db, sam, 'team:av', {})).toBe(false);
		// A room this person cannot read takes no choice.
		expect(await setRoomPref(db, sam, 'leaders', { level: 'all' })).toBe(false);
	});
});

describe('drafts', () => {
	it('are kept per person and room, and a send clears them without deleting the row', async () => {
		expect(await saveDraft(db, sam, 'team:av', 'half a thought')).toBe(true);
		expect(await draftFor(db, sam, await open(sam, 'team:av'))).toBe('half a thought');
		expect(await draftFor(db, pat, await open(pat, 'team:av'))).toBe('');
		const r = await postMessage(db, sam, await open(sam, 'team:av'), 'the whole thought');
		expect(r.ok).toBe(true);
		expect(await draftFor(db, sam, await open(sam, 'team:av'))).toBe('');
		const rows = db.raw.prepare(`SELECT COUNT(*) AS n FROM chat_drafts`).get() as { n: number };
		expect(rows.n).toBe(1);
	});
	it('are refused for a room the person cannot post in', async () => {
		expect(await saveDraft(db, sam, 'leaders', 'nope')).toBe(false);
	});
});

describe('favourite GIFs', () => {
	it('take shelf and Giphy references only, and come off without being deleted', async () => {
		expect(await setGifFav(db, sam, 'gif:g_abcdef12', true)).toBe(true);
		expect(await setGifFav(db, sam, 'https://example.com/x.gif', true)).toBe(false);
		expect(await gifFavs(db, sam)).toEqual(['gif:g_abcdef12']);
		expect(await setGifFav(db, sam, 'gif:g_abcdef12', false)).toBe(true);
		expect(await gifFavs(db, sam)).toEqual([]);
		const rows = db.raw.prepare(`SELECT COUNT(*) AS n FROM chat_gif_favs`).get() as { n: number };
		expect(rows.n).toBe(1);
	});
});

describe('inline replies', () => {
	it('name the first name and first words of a shown message in the same room', async () => {
		const first = await postMessage(db, pat, await open(pat, 'team:av'), '**Doors** at 9');
		if (!first.ok) throw new Error('post');
		const reply = await postMessage(db, sam, await open(sam, 'team:av'), 'On it', new Date(), {
			ref: first.id
		});
		if (!reply.ok) throw new Error('reply');
		const read = await readMessages(db, sam, await open(sam, 'team:av'));
		const m = read?.messages.find((x) => x.id === reply.id);
		expect(m?.ref).toMatchObject({ id: first.id, who: 'Pat', words: 'Doors at 9', gone: false });
		expect(m?.root ?? null).toBeNull();
	});
	it('drop a reference to another room, and say "gone" once the original is hidden', async () => {
		const other = await postMessage(db, jordan, await open(jordan, 'leaders'), 'leaders only');
		if (!other.ok) throw new Error('post');
		const r = await postMessage(db, sam, await open(sam, 'team:av'), 'hm', new Date(), {
			ref: other.id
		});
		if (!r.ok) throw new Error('reply');
		const read1 = await readMessages(db, sam, await open(sam, 'team:av'));
		expect(read1?.messages.find((x) => x.id === r.id)?.ref).toBeUndefined();

		const first = await postMessage(db, pat, await open(pat, 'team:av'), 'first');
		if (!first.ok) throw new Error('post');
		const reply = await postMessage(db, sam, await open(sam, 'team:av'), 'second', new Date(), {
			ref: first.id
		});
		if (!reply.ok) throw new Error('reply');
		await setHidden(db, jordan, first.id, true);
		const read2 = await readMessages(db, sam, await open(sam, 'team:av'));
		expect(read2?.messages.find((x) => x.id === reply.id)?.ref).toMatchObject({
			gone: true,
			words: ''
		});
	});
});

describe('pictures', () => {
	it('keep plain alt words and the spoiler', async () => {
		const bucket = {
			async put() {
				return {};
			}
		} as unknown as R2Bucket;
		const a = await open(sam, 'team:av');
		const r = await postMessage(db, sam, a, '', new Date(), {
			picture: { bytes: gpsJpeg(), bucket, alt: 'The desk\nat night', spoiler: true }
		});
		expect(r.ok).toBe(true);
		const pic = (await readMessages(db, sam, a))?.messages.at(-1)?.picture;
		expect(pic?.alt).toBe('The desk at night');
		expect(pic?.spoiler).toBe(true);
	});
});

describe('room order', () => {
	it('moves a custom room for those who may manage it, and refuses others', async () => {
		const a = await createRoom(db, jordan, { team: 'av', title: 'Alpha' });
		const b = await createRoom(db, jordan, { team: 'av', title: 'Bravo' });
		if (!a.ok || !b.ok) throw new Error('rooms');
		const order = async () =>
			(await listRooms(db, jordan))!.rooms.filter((r) => r.kind === 'custom').map((r) => r.label);
		expect(await order()).toEqual(['All teams', 'Alpha', 'Bravo']);
		expect(await moveRoom(db, sam, b.id, 'up')).toBe(false);
		expect(await moveRoom(db, jordan, b.id, 'up')).toBe(true);
		expect(await order()).toEqual(['All teams', 'Bravo', 'Alpha']);
		// The ready-made "All teams" room is an ordinary room in the order too.
		expect(await moveRoom(db, jordan, b.id, 'up')).toBe(true);
		expect(await order()).toEqual(['Bravo', 'All teams', 'Alpha']);
		expect(await moveRoom(db, jordan, b.id, 'up')).toBe(false);
	});
});

describe('direct messages from "Only leaders"', () => {
	it('refuses a teammate and lets a leader start one', async () => {
		await saveChatPrefs(db, pat, { dmFrom: 'leaders' });
		expect(await openDm(db, sam, ['Pat Kim'], '')).toEqual({
			ok: false,
			message: 'That is not available now.'
		});
		expect((await openDm(db, jordan, ['Pat Kim'], '')).ok).toBe(true);
	});
});
