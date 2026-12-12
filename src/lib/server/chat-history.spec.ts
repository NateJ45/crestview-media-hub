// Chat parity package 2 (message list): older messages come in pages through the same door, a
// link to an old message loads the page around it, "Mark unread from here" moves only the
// person's own read marker, and a forward is a snapshot to at most five rooms. Placeholder names.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import {
	AROUND_SPAN,
	FORWARD_MAX,
	HISTORY_PAGE,
	PAGE_SIZE,
	mentionsPerson,
	quickReactions
} from '#lib/chat.js';
import { headStamp } from '#lib/chat-ui.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	markRead,
	markUnreadFrom,
	postMessage,
	readMessages,
	type ChatViewer,
	type OkAccess
} from './chat';
import { editMessage, forwardMessages } from './chat-hub';
import { saveHubSettings } from './hub-settings';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam Lee', ['volunteer', 'av:member']);
const pat = v('Pat Wu', ['volunteer', 'av:member']);

const open = async (who: ChatViewer, room: string) => {
	const a = await accessForRoom(db, who, room);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
};

const START = Date.parse('2026-12-01T14:00:00Z');
/** Post `n` messages from Sam, ten seconds apart so the per-minute limit never bites. */
async function fill(room: OkAccess, n: number, who = sam) {
	const ids: number[] = [];
	for (let i = 0; i < n; i++) {
		const r = await postMessage(db, who, room, `Message ${i + 1}`, new Date(START + i * 10_000));
		if (!r.ok) throw new Error(`post ${i}: ${r.reason}`);
		ids.push(r.id);
	}
	return ids;
}

beforeEach(async () => {
	db = memoryD1();
	await saveHubSettings(
		db,
		{ ...HUB_SETTINGS_DEFAULTS, teamChat: true, chatHubRooms: true } as HubSettings,
		'test',
		'Pat'
	);
});

describe('history pages', () => {
	it('the latest page is the newest 60, with older ones to fetch', async () => {
		const room = await open(sam, 'team:av');
		const ids = await fill(room, 130);
		const view = await readMessages(db, sam, room);
		expect(view.messages).toHaveLength(PAGE_SIZE);
		expect(view.messages.at(-1)!.id).toBe(ids.at(-1));
		expect(view.older).toBe(true);
		expect(view.newer).toBe(false);
	});

	it('before pages walk back by 50 until the start of the room, with no gap', async () => {
		const room = await open(sam, 'team:av');
		const ids = await fill(room, 130);
		let view = await readMessages(db, sam, room);
		const seen = view.messages.map((m) => m.id);
		let pages = 0;
		while (view.older) {
			view = await readMessages(db, sam, room, 0, { before: seen[0] });
			expect(view.messages.length).toBeLessThanOrEqual(HISTORY_PAGE);
			// Oldest first, and the page ends right where the last one began.
			expect(view.messages.at(-1)!.id).toBeLessThan(seen[0]);
			seen.unshift(...view.messages.map((m) => m.id));
			pages++;
		}
		expect(pages).toBe(2);
		expect(seen).toEqual(ids);
		expect(view.older).toBe(false);
	});

	it('a link to an old message loads the page around it, then pages down to the present', async () => {
		const room = await open(sam, 'team:av');
		const ids = await fill(room, 130);
		const mid = ids[64];
		const view = await readMessages(db, sam, room, 0, { around: mid });
		expect(view.messages).toHaveLength(AROUND_SPAN * 2 + 1);
		expect(view.messages.map((m) => m.id)).toContain(mid);
		expect(view.older).toBe(true);
		expect(view.newer).toBe(true);
		// Near the start there is nothing older to show.
		const early = await readMessages(db, sam, room, 0, { around: ids[3] });
		expect(early.messages[0].id).toBe(ids[0]);
		expect(early.older).toBe(false);
		// Paging down from the window's end continues in order, and ends at the present.
		let tail = view.messages.at(-1)!.id;
		let more = view.newer;
		while (more) {
			const n = await readMessages(db, sam, room, 0, { next: tail });
			expect(n.messages[0].id).toBeGreaterThan(tail);
			tail = n.messages.at(-1)!.id;
			more = !!n.newer;
		}
		expect(tail).toBe(ids.at(-1));
	});

	it("another room's message gives nothing, so a guessed id learns nothing", async () => {
		const av = await open(sam, 'team:av');
		const help = await open(sam, 'hub:help-desk');
		const other = await fill(help, 3);
		await fill(av, 5);
		const view = await readMessages(db, sam, av, 0, { around: other[1] });
		expect(view.messages).toHaveLength(0);
		const back = await readMessages(db, sam, av, 0, { before: other[0] });
		expect(back.messages.every((m) => m.id < other[0])).toBe(true);
	});
});

describe('mark unread from here', () => {
	it("moves only this person's marker back to just before that message", async () => {
		const room = await open(sam, 'team:av');
		const ids = await fill(room, 6);
		const patRoom = await open(pat, 'team:av');
		await markRead(db, pat, patRoom, ids.at(-1)!);
		expect((await readMessages(db, pat, patRoom)).unread).toBe(0);
		expect(await markUnreadFrom(db, pat, patRoom, ids[3])).toBe(true);
		const view = await readMessages(db, pat, patRoom);
		expect(view.readUpTo).toBe(ids[3] - 1);
		expect(view.unread).toBe(3);
		// Sam's own marker never moved.
		expect((await readMessages(db, sam, room)).readUpTo).toBe(0);
	});

	it('refuses a message that is not in this room', async () => {
		const av = await open(pat, 'team:av');
		const help = await open(sam, 'hub:help-desk');
		const [other] = await fill(help, 1);
		expect(await markUnreadFrom(db, pat, av, other)).toBe(false);
		expect(await markUnreadFrom(db, pat, av, -4)).toBe(false);
	});
});

describe('forwarding', () => {
	it('goes to several rooms at once as a snapshot that remembers where it came from', async () => {
		const av = await open(sam, 'team:av');
		const [id] = await fill(av, 1);
		const r = await forwardMessages(
			db,
			sam,
			av,
			id,
			['hub:help-desk', 'hub:gear-and-faults'],
			'  See   this ',
			undefined,
			new Date(START + 3_600_000)
		);
		expect(r.ok && r.sent.length).toBe(2);
		const help = await open(sam, 'hub:help-desk');
		const copy = (await readMessages(db, sam, help)).messages[0];
		expect(copy.body).toBe('Message 1');
		expect(copy.fwd).toMatchObject({ who: 'Sam', note: 'See this' });
		// An edit of the original never changes the copy.
		expect((await editMessage(db, sam, av, id, 'Changed words')).ok).toBe(true);
		expect((await readMessages(db, sam, help)).messages[0].body).toBe('Message 1');
	});

	it('stops at five rooms, and a room that stays put never receives one', async () => {
		const av = await open(sam, 'team:av');
		const [id] = await fill(av, 1);
		const six = Array.from({ length: FORWARD_MAX + 1 }, (_, i) => `hub:r${i}`);
		const tooMany = await forwardMessages(db, sam, av, id, six, '', undefined);
		expect(tooMany.ok).toBe(false);
		const none = await forwardMessages(db, sam, av, id, ['hub:prayer'], '', undefined);
		expect(none.ok).toBe(false);
	});
});

describe('small helpers', () => {
	it("quick reactions put a person's own most used first, then the fixed ones", () => {
		expect(quickReactions(['🔥', '👍'], 3)).toEqual(['🔥', '👍', '❤️']);
		expect(quickReactions(undefined, 3)).toEqual(['👍', '❤️', '😂']);
		expect(quickReactions([':team_cheer:'], 6)).toHaveLength(6);
	});
	it('a message mentions you by first name, @room, or @leaders when you lead', () => {
		expect(mentionsPerson('Thanks @Sam!', 'Sam Lee')).toBe(true);
		expect(mentionsPerson('Thanks @Samuel', 'Sam Lee')).toBe(false);
		expect(mentionsPerson('Heads up @room', 'Pat Wu')).toBe(true);
		expect(mentionsPerson('@leaders please', 'Pat Wu')).toBe(false);
		expect(mentionsPerson('@leaders please', 'Pat Wu', true)).toBe(true);
	});
	it('message heads say Today, Yesterday, then the date', () => {
		const now = '2026-12-11T17:00:00Z';
		expect(headStamp('2026-12-11T15:14:00Z', now)).toBe('Today at 10:14am');
		expect(headStamp('2026-12-10T23:02:00Z', now)).toBe('Yesterday at 6:02pm');
		expect(headStamp('2026-12-01T15:00:00Z', now)).toBe('Dec 1');
		expect(headStamp('2025-12-01T15:00:00Z', now)).toBe('Dec 1, 2025');
	});
});
