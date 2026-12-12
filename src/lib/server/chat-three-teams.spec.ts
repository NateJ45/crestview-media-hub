// Team chat across the three teams (Nathan, 2026-12-12): every team has its Leaders room inside its
// own category, Worship's leads have one of their own and no longer read AV's, everyone in chat has
// an "All teams" room, and a team a person leads is their category, not "Other teams".
// Placeholder names only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import {
	defaultTopic,
	leadersRoomId,
	promptDraft,
	roomLabel,
	seenByWords,
	welcomePrompts
} from '#lib/chat.js';
import { groupRooms, type RoomItem } from '#lib/chat-ui.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { accessForRoom, listRooms, setRoomTopic, type ChatViewer } from './chat';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const admin = v('Casey Fox', ['volunteer', 'admin']);
const coordinator = v('Jordan Bell', ['volunteer', 'coordinator']);
const creativeLead = v('Robin Ash', ['volunteer', 'creative:member', 'creative:lead']);
const worshipLead = v('Wes Lund', ['volunteer', 'worship:lead']);
const worshipMember = v('Wren Day', ['volunteer', 'worship:member']);
const avMember = v('Sam Lee', ['volunteer', 'av:member']);
const creativeMember = v('Pat Kim', ['volunteer', 'creative:member']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}
function person(rota: string, email: string) {
	db.raw
		.prepare(`INSERT INTO people (rota, sort, status, email) VALUES (?, 1, 'On rota', ?)`)
		.run(rota, email);
	db.raw
		.prepare(
			`INSERT INTO av_people (rota, full, status, email, guardian, changed_at, changed_by)
			 VALUES (?, ?, 'On rota', ?, '', '2026-11-01T00:00:00Z', 'test')`
		)
		.run(rota, rota, email);
}
const rail = async (who: ChatViewer) => {
	const list = await listRooms(db, who);
	if (!list) throw new Error('no chat');
	return { list, grouped: groupRooms(list.rooms as unknown as RoomItem[]) };
};
const names = (rooms: { label: string }[]) => rooms.map((r) => r.label);

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
});

describe('a Leaders room is named from its own id', () => {
	it('says AV, Creative and Worship leaders with the real access object, never AV twice', async () => {
		const out: string[] = [];
		for (const t of ['av', 'creative', 'worship'] as const) {
			const a = await accessForRoom(db, admin, leadersRoomId(t));
			if (!a.ok) throw new Error(a.reason);
			// The access object carries `roomId`, not `id`: the bug named every one "AV leaders".
			out.push(roomLabel(a));
		}
		expect(out).toEqual(['AV leaders', 'Creative leaders', 'Worship leaders']);
		const labels = (await rail(admin)).list.rooms
			.filter((r) => r.kind === 'leaders')
			.map((r) => r.label);
		expect(labels).toEqual(['AV leaders', 'Creative leaders', 'Worship leaders']);
		expect(roomLabel({ kind: 'leaders', team: null, title: '', id: 'leaders:youth' })).toBe(
			'Leaders'
		);
	});
});

describe('the Worship leaders room', () => {
	it('opens for a Worship lead and an admin, not an AV coordinator, a member or a young person', async () => {
		expect((await accessForRoom(db, worshipLead, 'leaders:worship')).ok).toBe(true);
		expect((await accessForRoom(db, admin, 'leaders:worship')).ok).toBe(true);
		expect(await accessForRoom(db, coordinator, 'leaders:worship')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
		expect((await accessForRoom(db, worshipMember, 'leaders:worship')).ok).toBe(false);
		person('Wes Lund', 'wes@example.test');
		expect((await markMinor(db, 'Wes Lund', '2028-03', 'Pat')).ok).toBe(true);
		await settings({ teamChat: true, chatMinors: true });
		expect((await accessForRoom(db, worshipLead, 'leaders:worship')).ok).toBe(false);
	});

	it('no longer lets a Worship lead read the AV Leaders room, while an AV coordinator and an admin do', async () => {
		expect(await accessForRoom(db, worshipLead, 'leaders')).toEqual({
			ok: false,
			reason: 'forbidden'
		});
		expect((await accessForRoom(db, coordinator, 'leaders')).ok).toBe(true);
		expect((await accessForRoom(db, admin, 'leaders')).ok).toBe(true);
		// Creative's room stays with Creative's leads and admins.
		expect((await accessForRoom(db, creativeLead, 'leaders:creative')).ok).toBe(true);
		expect((await accessForRoom(db, coordinator, 'leaders:creative')).ok).toBe(false);
		// A Worship lead still holds chat.oversee: they read a team room they are not in.
		expect((await accessForRoom(db, worshipLead, 'team:av')).ok).toBe(true);
	});
});

describe('the All teams room', () => {
	it('is there for a member of any one team', async () => {
		for (const who of [avMember, creativeMember, worshipLead, coordinator, admin]) {
			const a = await accessForRoom(db, who, 'room:allteams');
			expect(a.ok && roomLabel(a)).toBe('All teams');
		}
		expect((await rail(avMember)).list.rooms.map((r) => r.id)).toContain('room:allteams');
	});

	it('is refused to an under-18 while chatMinors is off', async () => {
		person('Sam Lee', 'sam@example.test');
		expect((await markMinor(db, 'Sam Lee', '2028-03', 'Pat')).ok).toBe(true);
		expect(await accessForRoom(db, avMember, 'room:allteams')).toEqual({
			ok: false,
			reason: 'minor'
		});
	});

	it('is an ordinary room a leader can archive, and then the Everyone heading is gone', async () => {
		const before = (await rail(admin)).grouped;
		expect(before.groups.find((g) => g.key === 'everyone')?.rooms.map((r) => r.id)).toEqual([
			'room:allteams'
		]);
		db.raw
			.prepare(`UPDATE chat_rooms SET archived_at = '2026-12-13T00:00:00Z' WHERE id = ?`)
			.run('room:allteams');
		expect((await rail(admin)).grouped.groups.some((g) => g.key === 'everyone')).toBe(false);
	});
});

describe('the rail groups', () => {
	it('puts Everyone first, then AV, Creative, Worship with each Leaders room inside, for an admin', async () => {
		const { grouped } = await rail(admin);
		expect(grouped.groups.map((g) => g.key)).toEqual(['everyone', 'av', 'creative', 'worship']);
		const by = (k: string) => names(grouped.groups.find((g) => g.key === k)!.rooms);
		expect(by('everyone')).toEqual(['All teams']);
		expect(by('av')).toEqual(['AV team', 'AV leaders']);
		expect(by('creative')).toEqual(['Creative team', 'Creative leaders']);
		expect(by('worship')).toEqual(['Worship team', 'Worship leaders']);
		// An admin leads every team: nothing sits under "Other teams".
		expect(grouped.other).toEqual([]);
	});

	it('keeps rooms read only by oversight under Other teams for an AV coordinator', async () => {
		const { grouped } = await rail(coordinator);
		expect(grouped.groups.map((g) => g.key)).toEqual(['everyone', 'av']);
		expect(names(grouped.groups.find((g) => g.key === 'av')!.rooms)).toEqual([
			'AV team',
			'AV leaders'
		]);
		expect(names(grouped.other)).toEqual(['Creative team', 'Worship team']);
	});

	it('shows a Worship lead their own team with its Leaders room and no AV leaders', async () => {
		const { grouped } = await rail(worshipLead);
		expect(names(grouped.groups.find((g) => g.key === 'worship')!.rooms)).toEqual([
			'Worship team',
			'Worship leaders'
		]);
		expect(grouped.groups.some((g) => g.key === 'leaders')).toBe(false);
		expect(names(grouped.other)).toEqual(['AV team', 'Creative team']);
	});
});

describe('ready-made names, topics and first lines', () => {
	it('names the team rooms "<Team> team" and keeps the leaders and All teams names', () => {
		const label = (id: string, team: 'av' | 'creative' | 'worship' | 'youth') =>
			roomLabel({ kind: 'team', team, title: '', id });
		expect(label('team:av', 'av')).toBe('AV team');
		expect(label('team:creative', 'creative')).toBe('Creative team');
		expect(label('team:worship', 'worship')).toBe('Worship team');
		expect(label('team:youth', 'youth')).toBe('Youth team');
		expect(roomLabel({ kind: 'custom', team: null, title: 'All teams' })).toBe('All teams');
	});

	it('shows a default topic until a leader sets one, and brings it back when it is cleared', async () => {
		const open = async (who: ChatViewer, id: string) => {
			const a = await accessForRoom(db, who, id);
			if (!a.ok) throw new Error(a.reason);
			return a;
		};
		expect((await open(admin, 'team:av')).topic).toBe(defaultTopic('team:av'));
		expect((await open(admin, 'leaders:worship')).topic).toBe(defaultTopic('leaders:worship'));
		expect((await open(admin, 'room:allteams')).topic).toBe(
			'News and chat for AV, Creative and Worship together.'
		);
		expect((await setRoomTopic(db, admin, 'team:av', 'Our own words')).ok).toBe(true);
		expect((await open(admin, 'team:av')).topic).toBe('Our own words');
		expect((await setRoomTopic(db, admin, 'team:av', '')).ok).toBe(true);
		expect((await open(admin, 'team:av')).topic).toBe(defaultTopic('team:av'));
	});

	it('keeps every default under the topic limit and fits first lines to each room', () => {
		for (const id of ['team:av', 'team:creative', 'team:worship', 'team:youth', 'leaders'])
			expect([...defaultTopic(id)].length).toBeLessThanOrEqual(120);
		expect(welcomePrompts({ kind: 'team', team: 'worship', roomId: 'team:worship' })).toEqual([
			"Share this Sunday's setlist",
			'Ask who can make rehearsal',
			'Post a chart or a recording'
		]);
		expect(welcomePrompts({ kind: 'custom', team: null, roomId: 'room:allteams' })[0]).toBe(
			'Say hello to the other teams'
		);
	});

	it('turns a prompt into a draft to finish, never the bare instruction', () => {
		expect(promptDraft('Ask a question any team can answer')).toBe('Quick question for any team: ');
		expect(promptDraft('Running late?')).toBe('Running late?');
		for (const kind of ['leaders', 'ask', 'dm', 'job', 'first'])
			for (const p of welcomePrompts({ kind, team: null }))
				if (!p.endsWith('?')) expect(promptDraft(p)).not.toBe(p);
		for (const team of ['av', 'creative', 'worship', 'youth'] as const)
			for (const p of welcomePrompts({ kind: 'team', team }))
				if (!p.endsWith('?')) expect(promptDraft(p)).not.toBe(p);
		for (const p of welcomePrompts({ kind: 'custom', team: null, roomId: 'room:allteams' }))
			expect(promptDraft(p)).not.toBe(p);
	});

	it('says who can read a room once, without repeating the leaders', () => {
		expect(seenByWords({ kind: 'custom', team: null })).toBe(
			'Everyone on the team can read this room.'
		);
		expect(seenByWords({ kind: 'team', team: 'av' })).toBe(
			'Everyone on the AV team and the leaders can read this room.'
		);
	});
});
