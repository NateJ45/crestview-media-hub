// The chat AI helpers (server/chat-ai.ts). The Anthropic API is never called: `fetch` is a fake that
// records exactly what would be sent. Placeholder names and content only.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import { crewRoomId } from '#lib/chat-crew.js';
import { accessForRoom, postMessage, type ChatViewer, type OkAccess } from './chat';
import { saveEvent } from './events';
import { saveHubSettings } from './hub-settings';
import { markMinor } from './minors';
import { AS, seedSearch, TODAY } from './search/seed.testutil';
import { refreshIndex } from './search/refresh';
import { scopeFor } from './search/viewer';
import { listPages, getPageBySlug } from './wiki';
import {
	AI_LABEL,
	COST_TENTHS,
	HUB_KINDS,
	MODEL_QUICK,
	MODEL_SUMMARY,
	askHub,
	bullets,
	catchMeUp,
	clearWinner,
	draftBrief,
	draftGuide,
	findPanicCard,
	matchCards,
	parseGuide,
	roomMayBeRead,
	saveGuideDraft,
	scrub,
	spendToday,
	takeBudget,
	unreadWords,
	withoutNames,
	type AiDeps
} from './chat-ai';

let db: Awaited<ReturnType<typeof seedSearch>>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam', ['volunteer', 'av:member']);
const pat = v('Pat', ['volunteer', 'av:member']);
// A leader: coordinator. (AS.coordinator is rota "Sam" in the search fixtures.)
const lead = v('Jordan', ['volunteer', 'coordinator']);

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Pat');
}
const ON = { teamChat: true, chatAi: true } as const;

/** A fake Messages API: records each request and answers with the given text. */
function fake(reply: string | (() => Response)) {
	const calls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] =
		[];
	const f = vi.fn(async (url: string, init: RequestInit) => {
		calls.push({
			url,
			headers: init.headers as Record<string, string>,
			body: JSON.parse(String(init.body))
		});
		return typeof reply === 'function'
			? reply()
			: Response.json({ content: [{ type: 'text', text: reply }], stop_reason: 'end_turn' });
	});
	const deps: AiDeps = { key: 'test-key-not-real', fetch: f as unknown as typeof fetch };
	return { calls, f, deps };
}
const userText = (c: { body: Record<string, unknown> }) =>
	String((c.body.messages as { content: string }[])[0].content);

async function room(viewer: ChatViewer, id: string) {
	const a = await accessForRoom(db, viewer, id);
	if (!a.ok) throw new Error(`no access to ${id}`);
	return a;
}
const say = async (viewer: ChatViewer, a: OkAccess, body: string, replyTo?: number) => {
	const r = await postMessage(db, viewer, a, body, new Date(), replyTo ? { replyTo } : {});
	if (!r.ok) throw new Error('post failed');
	return r;
};

beforeEach(async () => {
	db = await seedSearch();
	await refreshIndex(db, { today: TODAY });
	await settings(ON);
});

describe('the door', () => {
	it('is shut with the switch off, with no key, without chat.ai and for an under-18', async () => {
		const { deps, f } = fake('- ok');
		const scope = await scopeFor(db, AS.volunteer);
		await settings({ teamChat: true, chatAi: false });
		let r = await catchMeUp(db, deps, sam, 'team:av');
		expect(r).toMatchObject({ ok: false, reason: 'off' });
		await settings(ON);
		r = await catchMeUp(db, { ...deps, key: undefined }, sam, 'team:av');
		expect(r).toMatchObject({ ok: false, reason: 'off' });
		r = await catchMeUp(db, deps, v('guest:1', ['guest', 'viewer']), 'team:av');
		expect(r).toMatchObject({ ok: false, reason: 'forbidden' });
		await markMinor(db, 'Sam', '2029-03', 'Pat');
		await settings({ ...ON, chatMinors: true });
		const q = await askHub(db, deps, sam, scope, 'team:av', 'How do I set the choir microphones?');
		expect(q).toMatchObject({ ok: false, reason: 'forbidden' });
		expect(f).not.toHaveBeenCalled();
	});

	it('keeps helpers out of direct messages and, with young people in chat, out of every room but Leaders', () => {
		const base = {
			ok: true,
			roomId: 'x',
			subject: null,
			team: null,
			title: '',
			mayPost: true
		} as const;
		const a = (kind: OkAccess['kind']) =>
			({ ...base, kind, oversee: false, moderate: false, react: true, pin: false }) as OkAccess;
		expect(roomMayBeRead(a('dm'), false)).toBe(false);
		expect(roomMayBeRead(a('team'), false)).toBe(true);
		expect(roomMayBeRead(a('team'), true)).toBe(false);
		expect(roomMayBeRead(a('sunday'), true)).toBe(false);
		expect(roomMayBeRead(a('leaders'), true)).toBe(true);
	});
});

describe('@Hub, ask anything', () => {
	it('answers from the hub, every sentence with a source this person was given', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const { deps, calls } = fake(
			[
				'Switch on the desk before the amplifier rack. [1]',
				'Invented with a source nobody was given. [99]',
				'No source at all.'
			].join('\n')
		);
		const r = await askHub(db, deps, sam, scope, 'team:av', 'How do I power on the mixing desk?');
		expect(r.ok).toBe(true);
		if (!r.ok || !r.answer) throw new Error('no answer');
		expect(r.answer.label).toBe(AI_LABEL);
		expect(r.answer.sentences).toHaveLength(1);
		expect(r.answer.sources[0].href).toMatch(/^\//);
		// The request is the real Messages API shape, with the quick model and the key in the header.
		expect(calls[0].url).toBe('https://api.anthropic.com/v1/messages');
		expect(calls[0].headers['x-api-key']).toBe('test-key-not-real');
		expect(calls[0].headers['anthropic-version']).toBe('2023-06-01');
		expect(calls[0].body.model).toBe(MODEL_QUICK);
		expect(userText(calls[0])).toContain('Switch on the desk');
	});

	it('sends nothing and counts nothing when the hub has no answer', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const { deps, f } = fake('x [1]');
		const r = await askHub(db, deps, sam, scope, 'team:av', 'zzqx unrelated gibberish words');
		expect(r).toMatchObject({ ok: true, answer: null });
		expect(f).not.toHaveBeenCalled();
		expect(await spendToday(db)).toBe(0);
	});

	it('only reads hub-knowledge kinds: never a person, Sunday, fault, news or chat row', () => {
		for (const k of ['person', 'sunday', 'fault', 'chat', 'news', 'meeting', 'shoot', 'event'])
			expect(HUB_KINDS as readonly string[]).not.toContain(k);
	});

	it('says plainly when the service fails and keeps nothing', async () => {
		const scope = await scopeFor(db, AS.volunteer);
		const { deps } = fake(() => new Response('no', { status: 500 }));
		const err = vi.spyOn(console, 'error').mockImplementation(() => {});
		const r = await askHub(db, deps, sam, scope, 'team:av', 'How do I power on the mixing desk?');
		expect(r).toMatchObject({ ok: false, reason: 'failed' });
		// Only a status is ever logged, never the prompt.
		expect(JSON.stringify(err.mock.calls)).not.toContain('desk');
		err.mockRestore();
	});
});

describe('the guarded counters', () => {
	const limits = { cents: 1, person: 2 };
	it('stops a person at their daily limit and the hub at its ceiling, giving the person back', async () => {
		expect(await takeBudget(db, 'Sam', 'ask', limits)).toBe('ok');
		expect(await takeBudget(db, 'Sam', 'ask', limits)).toBe('ok');
		expect(await takeBudget(db, 'Sam', 'ask', limits)).toBe('limit-person');
		// One cent = 10 tenths: the two asks used 10, so a catch-up (14) cannot fit and Pat keeps her count.
		expect(await takeBudget(db, 'Pat', 'catchup', limits)).toBe('limit-hub');
		expect(await takeBudget(db, 'Pat', 'ask', { cents: 2, person: 1 })).toBe('ok');
		expect(await spendToday(db)).toBe(COST_TENTHS.ask * 3);
	});

	it('a zero cap or a zero limit stops everything', async () => {
		expect(await takeBudget(db, 'Sam', 'ask', { cents: 0, person: 5 })).toBe('limit-hub');
		expect(await takeBudget(db, 'Sam', 'ask', { cents: 5, person: 0 })).toBe('limit-person');
	});

	it('stores no name, no words and clears old days', async () => {
		db.raw
			.prepare(`INSERT INTO chat_ai_counts (day, who, n) VALUES ('2020-01-01', 'old', 3)`)
			.run();
		await takeBudget(db, 'Sam Lee', 'ask', { cents: 5, person: 5 });
		const rows = db.raw.prepare(`SELECT day, who, n FROM chat_ai_counts`).all() as {
			who: string;
		}[];
		expect(rows.some((r) => r.who === 'old')).toBe(false);
		expect(JSON.stringify(rows)).not.toMatch(/Sam/);
		for (const r of rows) expect(r.who === '*' || /^[0-9a-f]{16}$/.test(r.who)).toBe(true);
	});

	it('the helpers honour the settings caps through the door', async () => {
		await settings({ ...ON, chatAiPersonLimit: 1 });
		const a = await room(sam, 'team:av');
		await say(pat, await room(pat, 'team:av'), 'Pull the cable before the service please');
		const { deps } = fake('- they asked about a cable');
		expect(await catchMeUp(db, deps, sam, a.roomId)).toMatchObject({ ok: true });
		await say(pat, await room(pat, 'team:av'), 'And the second one too');
		expect(await catchMeUp(db, deps, sam, a.roomId)).toMatchObject({
			ok: false,
			reason: 'limit-person'
		});
	});
});

describe('Catch me up', () => {
	it('summarises only what this person has not read, with emails and numbers removed, and stores nothing', async () => {
		const a = await room(sam, 'team:av');
		const pa = await room(pat, 'team:av');
		await say(pat, pa, 'Bring spare batteries, call me on 555-0142 or pat@example.org');
		await say(sam, a, 'My own words should not be summarised back to me');
		const before = (
			db.raw.prepare(`SELECT COUNT(*) AS n FROM chat_messages`).get() as { n: number }
		).n;
		const { deps, calls } = fake('- Pat asked for spare batteries.');
		const r = await catchMeUp(db, deps, sam, a.roomId);
		expect(r).toMatchObject({ ok: true, label: AI_LABEL, count: 1 });
		if (!r.ok) throw new Error();
		expect(r.lines).toEqual(['Pat asked for spare batteries.']);
		expect(calls[0].body.model).toBe(MODEL_SUMMARY);
		const sent = userText(calls[0]);
		expect(sent).toContain('spare batteries');
		expect(sent).not.toMatch(/555-0142|pat@example\.org|own words/);
		// Nothing posted, nothing kept but the counts.
		expect(
			(db.raw.prepare(`SELECT COUNT(*) AS n FROM chat_messages`).get() as { n: number }).n
		).toBe(before);
		expect(JSON.stringify(db.raw.prepare(`SELECT * FROM chat_ai_counts`).all())).not.toContain(
			'batteries'
		);
	});

	it('has nothing to say when nothing is unread, and does not call the service', async () => {
		const { deps, f } = fake('- x');
		expect(await catchMeUp(db, deps, sam, 'team:av')).toMatchObject({
			ok: false,
			reason: 'nothing'
		});
		expect(f).not.toHaveBeenCalled();
	});

	it('never reads a room a young person can read: with chatMinors on only Leaders qualifies', async () => {
		await say(pat, await room(pat, 'team:av'), 'Something for the team room');
		await say(lead, await room(lead, 'leaders'), 'Something for the leaders');
		await settings({ ...ON, chatMinors: true });
		const { deps } = fake('- ok');
		expect(await catchMeUp(db, deps, sam, 'team:av')).toMatchObject({ ok: false, reason: 'where' });
		expect(
			await catchMeUp(db, deps, v('Jordan', ['volunteer', 'coordinator']), 'team:av')
		).toMatchObject({
			ok: false,
			reason: 'where'
		});
		const other = v('Sam', ['volunteer', 'coordinator']);
		expect(await catchMeUp(db, deps, other, 'leaders')).toMatchObject({ ok: true });
	});

	it('refuses a room the person cannot read', async () => {
		const { deps } = fake('- x');
		const creative = v('Alex', ['volunteer', 'creative:member']);
		expect(await catchMeUp(db, deps, creative, 'team:av')).toMatchObject({
			ok: false,
			reason: 'forbidden'
		});
	});

	it('reads unread words as data and trims bullets', () => {
		expect(bullets('- one\n* two\n3. three\n\n')).toEqual(['one', 'two', 'three']);
		expect(scrub('Mail a@b.co or ring +1 555 010 0199 now')).toBe(
			'Mail [address removed] or ring [number removed] now'
		);
		expect(unreadWords([], 0)).toEqual([]);
	});
});

describe('Thread into a guide', () => {
	const REPLY = [
		'TITLE: Reset the stage monitor',
		'SUMMARY: How to bring the monitor back when it goes quiet.',
		'---',
		'Short steps for Jordan to follow.',
		'',
		'1. Power the monitor off and on.',
		'2. Check the cable at the back.'
	].join('\n');

	async function thread() {
		const a = await room(lead, 'leaders');
		const root = await say(lead, a, 'The stage monitor went quiet this morning');
		await say(
			lead,
			a,
			'Pat said turn it off and on and check the cable',
			(root as { id: number }).id
		);
		return { a, root: (root as { id: number }).id };
	}

	it('drafts from a reply thread for a leader, takes first names out, and shows rather than stores', async () => {
		const { a, root } = await thread();
		const { deps, calls } = fake(REPLY);
		const r = await draftGuide(db, deps, lead, a.roomId, root);
		expect(r.ok).toBe(true);
		if (!r.ok) throw new Error();
		expect(r.title).toBe('Reset the stage monitor');
		expect(r.body).not.toMatch(/\bJordan\b/);
		expect(r.body).toContain('someone');
		expect(calls[0].body.model).toBe(MODEL_SUMMARY);
		expect((await listPages(db)).some((p) => p.title === 'Reset the stage monitor')).toBe(false);
	});

	it('is for leaders with guide rights only', async () => {
		const { deps } = fake(REPLY);
		expect(await draftGuide(db, deps, sam, 'team:av', null)).toMatchObject({
			ok: false,
			reason: 'forbidden'
		});
		const worship = v('Casey', ['volunteer', 'worship:lead']);
		expect(await draftGuide(db, deps, worship, 'leaders', null)).toMatchObject({ ok: false });
	});

	it("saves the leader's chosen draft as an UNPUBLISHED guide with its words as a draft, never live", async () => {
		const { deps } = fake('');
		const r = await saveGuideDraft(db, deps, lead, 'Jordan', {
			title: 'Reset the stage monitor',
			summary: 'Bring it back.',
			body: '1. Power it off and on.'
		});
		expect(r.ok).toBe(true);
		if (!r.ok) throw new Error();
		const row = db.raw
			.prepare(`SELECT unpublished, body, draft FROM wiki_pages WHERE id = ?`)
			.get(r.id) as { unpublished: number; body: string; draft: string | null };
		expect(row.unpublished).toBe(1);
		// A never-published guide keeps its words in the (hidden) page itself; readers cannot reach it.
		expect(row.body).toContain('Power it off and on');
		// Readers never see it.
		expect((await listPages(db)).some((p) => p.id === r.id)).toBe(false);
		expect(await getPageBySlug(db, 'reset-the-stage-monitor')).toBeNull();
	});

	it('refuses a save from someone without the right, and an empty guide', async () => {
		const { deps } = fake('');
		expect(
			await saveGuideDraft(db, deps, sam, 'Sam', { title: 'x', summary: '', body: 'y' })
		).toMatchObject({ ok: false });
		expect(
			await saveGuideDraft(db, deps, lead, 'Jordan', { title: '', summary: '', body: '' })
		).toMatchObject({ ok: false });
	});

	it('parses the three-part reply and takes named writers out', () => {
		expect(parseGuide(REPLY)?.body).toContain('1. Power the monitor');
		expect(parseGuide('no shape at all')).toBeNull();
		expect(withoutNames('Sam and sam fix it, same day', ['Sam'])).toBe(
			'someone and someone fix it, same day'
		);
	});
});

describe('Help mid-Sunday', () => {
	const SUNDAY = '2026-12-06';
	const NOW = new Date('2026-12-04T15:00:00Z');
	function seedCrew() {
		db.raw.prepare(`DELETE FROM services`).run();
		db.raw
			.prepare(
				`INSERT INTO services (id, date, special, note, trad_stream, trad_sound, trad_pro, trad_camera,
				   cont_sound, cont_pro, photo, video, sort) VALUES ('s1', ?, 0, '', 'Jamie', 'Alex', 'Drew', 'Sam', 'Pat', 'Morgan', NULL, NULL, 1)`
			)
			.run(SUNDAY);
		db.raw.prepare(`INSERT OR REPLACE INTO meta (key, value) VALUES ('setup', ?)`).run(
			JSON.stringify({
				services: [
					{ name: 'Traditional', short: 'Trad', before: '9:30', after: '9:30' },
					{ name: 'Contemporary', short: 'Contemp', before: '11:00', after: '11:00' }
				],
				swapDate: null,
				coordinators: '',
				specials: []
			})
		);
	}
	const CARDS = [
		{
			slug: 'a',
			title: 'Projector is blank',
			tries: [{ text: 'Check the HDMI cable' }],
			fallback: 'Use the TV'
		},
		{
			slug: 'b',
			title: 'No sound from the speakers',
			tries: [{ text: 'Unmute the desk' }],
			fallback: ''
		},
		{
			slug: 'c',
			title: 'Stream has dropped',
			tries: [{ text: 'Restart the encoder' }],
			fallback: ''
		}
	];

	it('matches in code, scoring the symptom above the steps, and only trusts a clear winner', () => {
		const m = matchCards('the projector is blank again', CARDS);
		expect(m[0].slug).toBe('a');
		expect(clearWinner(m)?.slug).toBe('a');
		const close = matchCards('sound and stream trouble', CARDS);
		expect(close.length).toBeGreaterThan(1);
		expect(clearWinner(close)).toBeNull();
		expect(matchCards('lovely morning everyone', CARDS)).toEqual([]);
	});

	it("offers the card's own steps with no model call when code is sure", async () => {
		seedCrew();
		const id = crewRoomId(SUNDAY, 'Traditional');
		const a = await accessForRoom(db, sam, id, NOW);
		if (!a.ok) throw new Error('no crew room');
		const post = await postMessage(db, sam, a, 'we have nothing on the screens right now', NOW);
		if (!post.ok) throw new Error();
		const { deps, f } = fake('1');
		const r = await findPanicCard(db, { ...deps, now: NOW }, sam, id, (post as { id: number }).id);
		expect(f).not.toHaveBeenCalled();
		if (!r.ok || !r.hit) throw new Error('no card');
		expect(r.hit.card.title).toBe('Nothing on the screens');
		expect(r.hit.label).toBeNull();
		expect(r.hit.card.tries.length).toBeGreaterThan(0);
		expect(r.hit.card.href).toContain('/my/help?card=');
	});

	it('uses the model only to pick between close cards, and only a real candidate number counts', async () => {
		seedCrew();
		const id = crewRoomId(SUNDAY, 'Traditional');
		const a = await accessForRoom(db, sam, id, NOW);
		if (!a.ok) throw new Error('no crew room');
		const post = await postMessage(db, sam, a, 'there is no sound at all', NOW);
		const mid = (post as { id: number }).id;
		const picked = fake('2');
		const r = await findPanicCard(db, { ...picked.deps, now: NOW }, sam, id, mid);
		expect(picked.f).toHaveBeenCalledTimes(1);
		expect(picked.calls[0].body.model).toBe(MODEL_QUICK);
		expect(picked.calls[0].body.max_tokens).toBeLessThanOrEqual(10);
		if (!r.ok || !r.hit) throw new Error('no card');
		expect(r.hit.label).toBe(AI_LABEL);
		expect(r.hit.card.title).toBe('No sound on the stream');
		// The steps shown are the card's own words, not the model's.
		expect(r.hit.card.tries.length).toBeGreaterThan(0);
		const bogus = fake('42');
		const none = await findPanicCard(db, { ...bogus.deps, now: NOW }, sam, id, mid);
		expect(none).toMatchObject({ ok: true, hit: null });
		const words = fake('Sure! The best card is the stream one.');
		expect(await findPanicCard(db, { ...words.deps, now: NOW }, sam, id, mid)).toMatchObject({
			ok: true,
			hit: null
		});
	});

	it('works only in a Sunday crew room', async () => {
		const { deps } = fake('1');
		expect(await findPanicCard(db, deps, sam, 'team:av', 1)).toMatchObject({
			ok: false,
			reason: 'forbidden'
		});
	});
});

describe('Brief helper', () => {
	async function makeEvent() {
		const r = await saveEvent(
			db,
			null,
			{
				team: 'av',
				title: 'Carol night',
				date: '2026-12-20',
				start: '18:00',
				endTime: '20:00',
				place: 'Main Sanctuary',
				notes: 'Doors at 5:30. Questions to lead@example.org or 555-0100.',
				roles: [{ id: '', name: 'Sound', needs: 1, jobKey: null }]
			},
			'Jordan'
		);
		if (!r.ok) throw new Error('event');
		return r.event.id;
	}

	it("drafts from the event's own fields for a leader, with contacts removed, and keeps nothing", async () => {
		const id = await makeEvent();
		const { deps, calls } = fake('- Arrive at 5:00\n- Sound check');
		const r = await draftBrief(db, deps, lead, `thread:event:${id}`);
		expect(r).toMatchObject({ ok: true, kind: 'event', label: AI_LABEL });
		const sent = userText(calls[0]);
		expect(sent).toContain('Carol night');
		expect(sent).toContain('Sound');
		expect(sent).not.toMatch(/lead@example\.org|555-0100/);
		expect(JSON.stringify(db.raw.prepare(`SELECT * FROM chat_ai_counts`).all())).not.toContain(
			'Carol'
		);
	});

	it('is for people who manage that event', async () => {
		const id = await makeEvent();
		const { deps, f } = fake('- x');
		expect(await draftBrief(db, deps, sam, `thread:event:${id}`)).toMatchObject({ ok: false });
		expect(f).not.toHaveBeenCalled();
		expect(await draftBrief(db, deps, lead, 'team:av')).toMatchObject({
			ok: false,
			reason: 'forbidden'
		});
	});
});
