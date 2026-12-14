// Worship leads are chat leaders (Nathan, 2026-12-05): a Worship leader, on the Roster or not, reads
// and posts in chat, sits under "Leaders" with the Leader chip, reads the Leaders room, answers
// Ask the leaders and moderates, exactly as a Setup C10 coordinator does. DMs stay private from
// them as from every leader; a worship member (not lead) has no chat. Off the Roster they are base
// role `guest`, keyed `guest:<id>`, with a chat person that carries first name and last initial
// only. Placeholder names and addresses only.
import { beforeEach, describe, expect, it } from 'vitest';
import { can, type AnyRole } from '#lib/capabilities.js';
import { worshipItemsFor } from '#lib/team.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	accessForRoom,
	asksForQueue,
	listRooms,
	mentionsAndReplies,
	openAskRoom,
	openDm,
	oversight,
	postMessage,
	readMessages,
	setHidden,
	type ChatViewer,
	type OkAccess
} from './chat';
import { chatPeople, forgetChatPeople, roomPeople } from './chat-people';
import { guestLeaders } from './chat-leaders';
import { loadDirectory } from './profiles';
import { saveHubSettings } from './hub-settings';
import { grantRole } from './role-grants';

let db: ReturnType<typeof memoryD1>;
const SALT = 'test-salt-worship-lead';

const leadRoles: AnyRole[] = ['guest', 'worship:lead'];
const guestLead = (id: string, roles: AnyRole[] = leadRoles): ChatViewer => ({
	key: `guest:${id}`,
	rota: null,
	roles
});
const sam: ChatViewer = { key: 'Sam', rota: 'Sam', roles: ['volunteer', 'av:member'] };
const jordan: ChatViewer = { key: 'Jordan', rota: 'Jordan', roles: ['volunteer', 'coordinator'] };

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Jordan');
}

/** A signed-in person off the Roster who holds a grant. */
async function offRoster(id: string, email: string, role: string, name: string) {
	db.raw
		.prepare(
			`INSERT INTO "user" (id, name, email, emailVerified, createdAt, updatedAt) VALUES (?, ?, ?, 1, 0, 0)`
		)
		.run(id, name, email);
	const r = await grantRole(db, { subject: email, kind: 'email', role, name }, 'Jordan');
	if (!r.ok) throw new Error(r.reason);
}

const room = async (v: ChatViewer, id: string) => {
	const a = await accessForRoom(db, v, id);
	if (!a.ok) throw new Error(`refused ${id}: ${a.reason}`);
	return a as OkAccess;
};

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
	forgetChatPeople();
});

describe('the capability map', () => {
	it('gives the Worship leader every chat leader capability and a worship member the plain ones', () => {
		for (const c of [
			'chat.read',
			'chat.post',
			'chat.react',
			'chat.voice',
			'chat.moderate',
			'chat.oversee',
			'chat.rooms.manage'
		] as const) {
			expect(can(['worship:lead'], c), c).toBe(true);
			// A worship member (since 2026-12-09) chats and reacts but never leads a room.
			expect(can(['guest', 'worship:member'], c), c).toBe(
				['chat.read', 'chat.post', 'chat.react', 'chat.voice'].includes(c)
			);
		}
	});

	it('shows the Chat item in the Worship frame only with chat.read while chat is on', () => {
		const has = (roles: AnyRole[], on: boolean) =>
			worshipItemsFor(roles, on).some((i) => i.href === '/my/chat');
		expect(has(['guest', 'worship:lead'], true)).toBe(true);
		expect(has(['guest', 'worship:lead'], false)).toBe(false);
		expect(has(['guest', 'worship:member'], true)).toBe(true);
	});
});

describe('a Worship leader off the Roster, keyed guest:<id>', () => {
	it('opens the Worship leaders room and a team room and posts', async () => {
		const g = guestLead('u1');
		const leaders = await room(g, 'leaders:worship');
		expect(leaders.mayPost).toBe(true);
		expect((await postMessage(db, g, leaders, 'Good morning leaders')).ok).toBe(true);
		const t = await room(g, 'team:worship');
		expect((await postMessage(db, g, t, 'Band, please arrive early')).ok).toBe(true);
		// Worship leads no longer read AV's Leaders room (2026-12-12), and an AV coordinator does not
		// read the Worship one; Sam (AV) reads neither; an admin reads both.
		expect((await accessForRoom(db, g, 'leaders')).ok).toBe(false);
		expect((await accessForRoom(db, jordan, 'leaders:worship')).ok).toBe(false);
		expect((await accessForRoom(db, sam, 'leaders:worship')).ok).toBe(false);
		const admin: ChatViewer = { key: 'Casey', rota: 'Casey', roles: ['volunteer', 'admin'] };
		expect((await accessForRoom(db, admin, 'leaders')).ok).toBe(true);
		const seen = await readMessages(db, admin, await room(admin, 'leaders:worship'));
		expect(seen.messages.map((m) => m.body)).toContain('Good morning leaders');
	});

	it('answers Ask the leaders and sees it in Needs you', async () => {
		const g = guestLead('u1');
		const id = await openAskRoom(db, sam);
		if (!id) throw new Error('no ask');
		expect((await postMessage(db, sam, await room(sam, id), 'A question')).ok).toBe(true);
		expect((await asksForQueue(db, g)).map((r) => r.room)).toEqual([id]);
		const a = await room(g, id);
		expect(a.mayPost).toBe(true);
		expect((await postMessage(db, g, a, 'Happy to help.')).ok).toBe(true);
		expect(await asksForQueue(db, g)).toEqual([]);
		// A leader answers asks and never opens one of their own, as a coordinator.
		expect(await openAskRoom(db, g)).toBeNull();
		expect((await listRooms(db, g))?.mayAsk).toBe(false);
	});

	it('moderates and oversees', async () => {
		const g = guestLead('u1');
		const t = await room(sam, 'team:av');
		const posted = await postMessage(db, sam, t, 'Something to hide');
		if (!posted.ok) throw new Error('post');
		const view = await oversight(db, g);
		expect(view).not.toBeNull();
		const hidden = await setHidden(db, g, posted.id, true);
		expect(hidden.ok).toBe(true);
	});

	it('has no direct messages, and a leader never reads one', async () => {
		const g = guestLead('u1');
		expect((await openDm(db, g, ['Sam'], undefined)).ok).toBe(false);
		const list = await listRooms(db, g);
		expect(list).not.toBeNull();
		expect(list?.dms ?? null).toBeNull();
	});

	it('is refused while teamChat is off, like every leader', async () => {
		await settings({ teamChat: false });
		expect((await accessForRoom(db, guestLead('u1'), 'leaders')).ok).toBe(false);
		expect(await listRooms(db, guestLead('u1'))).toBeNull();
	});

	it('gives a worship member (not lead) the team room, no Leaders room and no direct messages', async () => {
		const member = guestLead('u2', ['guest', 'worship:member']);
		expect(await listRooms(db, member)).not.toBeNull();
		expect((await accessForRoom(db, member, 'team:worship')).ok).toBe(true);
		expect((await accessForRoom(db, member, 'team:av')).ok).toBe(false);
		expect((await accessForRoom(db, member, 'leaders')).ok).toBe(false);
	});
});

describe('chat people for a Worship leader off the Roster', () => {
	it('is a Leader with first name and last initial, no face, no card, and listed in the directory', async () => {
		await offRoster('u1', 'pastor.placeholder@example.org', 'worshipLead', 'Pat Placeholder');
		await offRoster('u2', 'singer.placeholder@example.org', 'worship', 'Robin Example');
		const found = await guestLeaders(db);
		expect(found.map((g) => g.key)).toEqual(['guest:u1']);
		const people = await chatPeople(db, { roles: ['volunteer', 'coordinator'] }, SALT);
		const p = people.get('guest:u1');
		expect(p).toMatchObject({
			name: 'Pat P.',
			first: 'Pat',
			chip: 'Leader',
			leader: true,
			face: null,
			card: null
		});
		expect(p?.pid).toMatch(/^[0-9a-f]{20}$/);
		expect(people.has('guest:u2')).toBe(false);
		// The directory lists them (2026-12-09), by whole name since 2026-12-14, no contacts or words.
		const dir = await loadDirectory(db, { person: '', moderate: false });
		const listed = dir.find((d) => d.name === 'Pat Placeholder');
		expect(listed).toMatchObject({ email: '', phone: '', bio: '', leads: ['worship'] });
		expect(dir.some((d) => d.name.includes('@'))).toBe(false);
	});

	it('sits under Leaders in the Leaders room and the team rooms people column', async () => {
		await offRoster('u1', 'pastor.placeholder@example.org', 'worshipLead', 'Pat Placeholder');
		const people = await chatPeople(db, { roles: ['volunteer', 'coordinator'] }, SALT);
		const a = await room(jordan, 'team:worship');
		const groups = roomPeople(people, a, 'Jordan');
		const leaders = groups.find((g) => g.key === 'leaders');
		expect(leaders?.people.map((x) => x.name)).toContain('Pat P.');
		expect(leaders?.people.find((x) => x.name === 'Pat P.')?.chip).toBe('Leader');
	});

	it('a Creative lead is a Leader too, and each Leaders room lists its own team only (2026-12-12)', async () => {
		await offRoster('u1', 'pastor.placeholder@example.org', 'worshipLead', 'Pat Placeholder');
		await offRoster('u3', 'lens.placeholder@example.org', 'creativeLead', 'Casey Example');
		expect((await guestLeaders(db)).map((g) => g.key).sort()).toEqual(['guest:u1', 'guest:u3']);
		const people = await chatPeople(db, { roles: ['volunteer', 'coordinator'] }, SALT);
		expect(people.get('guest:u3')).toMatchObject({
			chip: 'Leader',
			leader: true,
			leads: ['creative']
		});
		const names = (a: OkAccess, key: string) =>
			roomPeople(people, a, key).flatMap((g) => g.people.map((x) => x.name));
		const creative = await room(guestLead('u3', ['guest', 'creative:lead']), 'leaders:creative');
		expect(names(creative, 'guest:u3')).toEqual(['Casey E.']);
		const worship = await room(guestLead('u1'), 'leaders:worship');
		expect(names(worship, 'guest:u1')).toEqual(['Pat P.']);
	});

	it('is mentioned by first name and finds the mention under their own key', async () => {
		await offRoster('u1', 'pastor.placeholder@example.org', 'worshipLead', 'Pat Placeholder');
		const g = guestLead('u1');
		const a = await room(jordan, 'team:worship');
		expect((await postMessage(db, jordan, a, '@Pat can you look at this?')).ok).toBe(true);
		const got = await mentionsAndReplies(db, g, { mentionsOnly: true });
		expect(got.map((m) => m.body)).toEqual(['@Pat can you look at this?']);
	});

	it('is not a chat person for someone who has never signed in', async () => {
		const r = await grantRole(
			db,
			{
				subject: 'new.placeholder@example.org',
				kind: 'email',
				role: 'worshipLead',
				name: 'New Person'
			},
			'Jordan'
		);
		expect(r.ok).toBe(true);
		expect(await guestLeaders(db)).toEqual([]);
	});
});
