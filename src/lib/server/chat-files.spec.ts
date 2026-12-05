// Team chat build A2 (docs/CHAT-NEXT-PLAN.md 1d and section 4): files, voice messages, link previews,
// polls and event cards. A file passes only when its name and its bytes agree, programs never pass,
// pictures and video lose their location, an unsent file is never served and a sent one only
// through the room's door; the daily total is one guarded insert. Previews are fetched once with a
// fake fetch here; hub links show only places the reader can open. Polls hold one vote a person
// and hide counts until they close when asked. A card's Yes goes through the board's own path.
// Placeholder names, files and pages only.
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnyRole } from '#lib/capabilities.js';
import { HUB_SETTINGS_DEFAULTS, type HubSettings } from '#lib/hub-settings.js';
import {
	DAILY_FILE_BYTES,
	MAX_FILES,
	checkFile,
	cleanFileName,
	sniffFile
} from '#lib/chat-attach.js';
import { cleanPoll } from '#lib/chat-poll.js';
import { firstLink, isPreviewable, readMeta, videoOf } from '#lib/chat-preview.js';
import { memoryD1 } from './d1-sqlite.testutil';
import { gpsJpeg } from './gps-jpeg.testutil';
import { fakeMp4 } from './mp4.testutil';
import {
	accessForRoom,
	answerCard,
	chatAttachment,
	chatStorage,
	closePoll,
	listPolls,
	postMessage,
	readMessages,
	removePreview,
	setHidden,
	storePreview,
	suggestOption,
	transcribeVoice,
	uploadAttachment,
	votePoll,
	type ChatViewer,
	type OkAccess
} from './chat';
import { fetchPreview } from './chat-link-fetch';
import { saveEvent } from './events';
import { saveHubSettings } from './hub-settings';
import { hasLocation } from './strip-location';

let db: ReturnType<typeof memoryD1>;

const v = (key: string, roles: AnyRole[]): ChatViewer => ({ key, rota: key, roles });
const sam = v('Sam', ['volunteer', 'av:member', 'creative:member']);
const pat = v('Pat', ['volunteer', 'av:member']);
const alex = v('Alex', ['volunteer', 'creative:member']);
const jordan = v('Jordan', ['volunteer', 'coordinator']);
const ROOM = 'team:av';

function fakeBucket() {
	const store = new Map<string, Uint8Array>();
	const bucket = {
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string, o?: { range?: { offset: number; length: number } }) {
			const b = store.get(key);
			if (!b) return null;
			const part = o?.range ? b.subarray(o.range.offset, o.range.offset + o.range.length) : b;
			return {
				body: new Blob([new Uint8Array(part)]).stream(),
				arrayBuffer: async () => part.slice().buffer
			};
		}
	} as unknown as R2Bucket;
	return { bucket, store };
}

async function settings(over: Partial<HubSettings>) {
	await saveHubSettings(db, { ...HUB_SETTINGS_DEFAULTS, ...over }, 'test', 'Jordan');
}
async function room(who: ChatViewer, id = ROOM) {
	const a = await accessForRoom(db, who, id);
	if (!a.ok) throw new Error(`refused: ${a.reason}`);
	return a as OkAccess;
}
const text = (s: string) => new TextEncoder().encode(s);
const pdf = () => text('%PDF-1.4\n% placeholder\n');

let bucket: R2Bucket;
let store: Map<string, Uint8Array>;

beforeEach(async () => {
	db = memoryD1();
	await settings({ teamChat: true });
	({ bucket, store } = fakeBucket());
});

describe('the file rules', () => {
	it('lets a file in only when its name and bytes agree', () => {
		expect(checkFile('Order.pdf', pdf())).toMatchObject({ ok: true, kind: 'document' });
		expect(checkFile('notes.txt', text('Bring the spare cable'))).toMatchObject({ ok: true });
		expect(checkFile('order.pdf', text('just words'))).toEqual({ ok: false, problem: 'mismatch' });
		expect(checkFile('song.flac', text('x'))).toEqual({ ok: false, problem: 'type' });
		expect(checkFile('empty.pdf', new Uint8Array())).toEqual({ ok: false, problem: 'empty' });
	});

	it('refuses programs and scripts by name and by bytes', () => {
		expect(checkFile('setup.exe', text('x'))).toEqual({ ok: false, problem: 'program' });
		expect(checkFile('photo.exe.jpg', gpsJpeg())).toEqual({ ok: false, problem: 'program' });
		expect(checkFile('page.html', text('<p>x</p>'))).toEqual({ ok: false, problem: 'program' });
		const mz = new Uint8Array([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0]);
		expect(checkFile('order.pdf', mz)).toEqual({ ok: false, problem: 'program' });
		expect(checkFile('notes.txt', text('#!/bin/sh\necho hi'))).toEqual({
			ok: false,
			problem: 'program'
		});
		expect(checkFile('notes.txt', text('<!doctype html><script>x</script>'))).toEqual({
			ok: false,
			problem: 'program'
		});
		expect(sniffFile(new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 1]))).toBe('program');
	});

	it('cleans names to the last part, never a path', () => {
		expect(cleanFileName('C:\\Users\\x\\Run sheet.pdf')).toBe('Run sheet.pdf');
		expect(cleanFileName('../../etc/passwd')).toBe('passwd');
		expect(cleanFileName('')).toBe('file');
		expect(cleanFileName(`${'a'.repeat(140)}.pdf`)).toMatch(/^a+\.pdf$/);
		expect(cleanFileName(`${'a'.repeat(140)}.pdf`).length).toBe(100);
	});
});

describe('files in a message', () => {
	it('uploads, links on send, and shows up to ten in order', async () => {
		const a = await room(sam);
		const one = await uploadAttachment(db, bucket, sam, a, { name: 'Run sheet.pdf', bytes: pdf() });
		const two = await uploadAttachment(db, bucket, sam, a, { name: 'photo.jpg', bytes: gpsJpeg() });
		expect(one.ok && two.ok).toBe(true);
		if (!one.ok || !two.ok) return;
		// Not sent yet: nobody can open it, not even its uploader.
		expect(await chatAttachment(db, bucket, sam, one.id)).toBeNull();
		const r = await postMessage(db, sam, a, '', new Date(), { files: [two.id, one.id] });
		expect(r.ok).toBe(true);
		const view = await readMessages(db, pat, await room(pat));
		expect(view.messages[0].files?.map((f) => [f.id, f.kind])).toEqual([
			[two.id, 'picture'],
			[one.id, 'document']
		]);
		expect(await chatAttachment(db, bucket, pat, one.id)).toMatchObject({ name: 'Run sheet.pdf' });
		// Someone who cannot open the room cannot open its files.
		expect(await chatAttachment(db, bucket, alex, one.id)).toBeNull();
	});

	it('strips location from pictures and video before R2', async () => {
		const a = await room(sam);
		const mov = fakeMp4({ telemetry: 'placeholder place' });
		expect(hasLocation('video/mp4', mov)).toBe(true);
		const pic = await uploadAttachment(db, bucket, sam, a, { name: 'p.jpg', bytes: gpsJpeg() });
		const vid = await uploadAttachment(db, bucket, sam, a, { name: 'clip.mov', bytes: mov });
		if (!pic.ok || !vid.ok) throw new Error('upload');
		expect(hasLocation('image/jpeg', store.get(`chat/files/${pic.id}`)!)).toBe(false);
		expect(hasLocation('video/mp4', store.get(`chat/files/${vid.id}`)!)).toBe(false);
	});

	it("never links someone else's file, another room's, or more than ten", async () => {
		const a = await room(sam);
		const up = await uploadAttachment(db, bucket, sam, a, { name: 'a.pdf', bytes: pdf() });
		if (!up.ok) throw new Error('upload');
		expect(
			await postMessage(db, pat, await room(pat), 'x', new Date(), { files: [up.id] })
		).toEqual({
			ok: false,
			reason: 'files',
			problem: 'unread'
		});
		const many = Array.from(
			{ length: MAX_FILES + 1 },
			(_, i) => `f_${String(i).padStart(16, '0')}`
		);
		expect(await postMessage(db, sam, a, 'x', new Date(), { files: many })).toEqual({
			ok: false,
			reason: 'files',
			problem: 'many'
		});
	});

	it('holds the daily total in one guarded insert', async () => {
		const a = await room(sam);
		db.raw
			.prepare(
				`INSERT INTO chat_files (id, room_id, kind, mime, name, bytes, r2_key, created_by, created_at)
				 VALUES ('f_0000000000000001', ?, 'document', 'application/pdf', 'big.pdf', ?, 'k', 'Sam', ?)`
			)
			.run(ROOM, DAILY_FILE_BYTES - 5, new Date().toISOString());
		expect(await uploadAttachment(db, bucket, sam, a, { name: 'a.pdf', bytes: pdf() })).toEqual({
			ok: false,
			problem: 'daily'
		});
		expect(
			(await uploadAttachment(db, bucket, pat, await room(pat), { name: 'a.pdf', bytes: pdf() })).ok
		).toBe(true);
	});

	it('keeps a hidden message’s files for leaders only, and counts storage', async () => {
		const a = await room(sam);
		const up = await uploadAttachment(db, bucket, sam, a, { name: 'a.pdf', bytes: pdf() });
		if (!up.ok) throw new Error('upload');
		const r = await postMessage(db, sam, a, 'see this', new Date(), { files: [up.id] });
		if (!r.ok) throw new Error('post');
		expect((await setHidden(db, jordan, r.id, true)).ok).toBe(true);
		expect(await chatAttachment(db, bucket, pat, up.id)).toBeNull();
		expect(await chatAttachment(db, bucket, jordan, up.id)).not.toBeNull();
		expect((await chatStorage(db)).files).toBe(1);
	});

	it('serves byte ranges for players', async () => {
		const a = await room(sam);
		const up = await uploadAttachment(db, bucket, sam, a, { name: 'a.pdf', bytes: pdf() });
		if (!up.ok) throw new Error('upload');
		await postMessage(db, sam, a, '', new Date(), { files: [up.id] });
		const part = await chatAttachment(db, bucket, pat, up.id, { offset: 2, length: 3 });
		expect(part?.range).toEqual({ offset: 2, length: 3 });
	});
});

describe('voice messages', () => {
	const webm = () => new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4]);

	it('take a transcript only on request, once, and never in a DM', async () => {
		const a = await room(sam);
		const up = await uploadAttachment(db, bucket, sam, a, {
			name: 'x.webm',
			bytes: webm(),
			voice: true,
			durationMs: 4200
		});
		expect(up).toMatchObject({ ok: true, kind: 'voice' });
		if (!up.ok) return;
		await postMessage(db, sam, a, '', new Date(), { files: [up.id] });
		const before = await readMessages(db, pat, await room(pat));
		expect(before.messages[0].files?.[0]).toMatchObject({ mayTranscribe: true, durationMs: 4200 });
		let calls = 0;
		const ai = {
			async run() {
				calls++;
				return { text: ' Bring   the spare cable ' };
			}
		};
		expect(await transcribeVoice(db, bucket, ai, pat, up.id)).toEqual({
			ok: true,
			text: 'Bring the spare cable'
		});
		expect(await transcribeVoice(db, bucket, ai, sam, up.id)).toEqual({
			ok: true,
			text: 'Bring the spare cable'
		});
		expect(calls).toBe(1);
		expect(await transcribeVoice(db, bucket, ai, alex, up.id)).toEqual({
			ok: false,
			reason: 'gone'
		});
	});

	it('refuses a voice upload that is not audio', async () => {
		const a = await room(sam);
		expect(
			await uploadAttachment(db, bucket, sam, a, { name: 'x.webm', bytes: pdf(), voice: true })
		).toEqual({ ok: false, problem: 'mismatch' });
	});
});

describe('link previews', () => {
	const page = `<html><head><title>Ignored</title>
		<meta property="og:title" content="Carol night &amp; more">
		<meta property="og:description" content="A placeholder page">
		<meta property="og:site_name" content="Example">
		<meta property="og:image" content="/pic.png"></head></html>`;
	const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
	const fakeFetch = (log: string[]) => async (url: string, init?: RequestInit) => {
		log.push(url);
		expect(init?.redirect).toBe('manual');
		expect(init?.credentials).toBe('omit');
		if (url.endsWith('/pic.png'))
			return new Response(png, { headers: { 'content-type': 'image/png' } });
		if (url.endsWith('/moved'))
			return new Response(null, {
				status: 301,
				headers: { location: 'http://plain.example.org/' }
			});
		return new Response(page, { headers: { 'content-type': 'text/html' } });
	};

	it('reads the first https link and refuses addresses and local names', () => {
		expect(firstLink('see https://news.example.org/a, then `https://code.example.org`')).toBe(
			'https://news.example.org/a'
		);
		expect(firstLink('http://plain.example.org')).toBeNull();
		expect(isPreviewable('https://192.168.1.4/')).toBe(false);
		expect(isPreviewable('https://printer.local/')).toBe(false);
		expect(isPreviewable('https://user:pw@site.example.org/')).toBe(false);
		expect(videoOf('https://youtu.be/dQw4w9WgXcQ')).toEqual({ site: 'youtube', id: 'dQw4w9WgXcQ' });
		expect(videoOf('https://vimeo.com/123456789')).toEqual({ site: 'vimeo', id: '123456789' });
		expect(readMeta(page, 'https://www.site.example.org/x')).toEqual({
			title: 'Carol night & more',
			description: 'A placeholder page',
			site: 'Example',
			image: 'https://www.site.example.org/pic.png'
		});
	});

	it('never follows a redirect to plain http', async () => {
		const log: string[] = [];
		expect(await fetchPreview('https://site.example.org/moved', fakeFetch(log))).toBeNull();
		expect(log).toEqual(['https://site.example.org/moved']);
	});

	it('is fetched once after sending, its picture kept by the hub, and removable by the writer', async () => {
		const a = await room(sam);
		const r = await postMessage(db, sam, a, 'Look: https://site.example.org/carol');
		expect(r.ok && r.previewUrl).toBe('https://site.example.org/carol');
		const log: string[] = [];
		await storePreview(
			db,
			bucket,
			ROOM,
			'https://site.example.org/carol',
			new Date(),
			fakeFetch(log)
		);
		await storePreview(
			db,
			bucket,
			ROOM,
			'https://site.example.org/carol',
			new Date(),
			fakeFetch(log)
		);
		expect(log.filter((u) => u.endsWith('/carol'))).toHaveLength(1);
		const view = await readMessages(db, pat, await room(pat));
		expect(view.messages[0].preview).toMatchObject({
			kind: 'web',
			title: 'Carol night & more',
			mayRemove: false
		});
		expect(view.messages[0].preview?.kind === 'web' && view.messages[0].preview.thumb).toMatch(
			/^\/my\/chat\/previews\/lp_[a-f0-9]{16}$/
		);
		if (!r.ok) return;
		expect((await removePreview(db, pat, r.id)).ok).toBe(false);
		expect((await removePreview(db, sam, r.id)).ok).toBe(true);
		expect((await readMessages(db, pat, await room(pat))).messages[0].preview).toBeUndefined();
	});

	it('draws a hub link from hub data, only for a reader who can open it', async () => {
		const a = await room(jordan);
		const r = await postMessage(
			db,
			jordan,
			a,
			'Check https://hub.example.org/admin/roster',
			new Date(),
			{
				hubOrigins: ['https://hub.example.org']
			}
		);
		expect(r.ok && r.previewUrl).toBeUndefined();
		expect((await readMessages(db, jordan, a)).messages[0].preview).toMatchObject({ kind: 'hub' });
		expect((await readMessages(db, pat, await room(pat))).messages[0].preview).toBeUndefined();
	});
});

describe('polls', () => {
	const make = async (over: Record<string, unknown> = {}) => {
		const a = await room(sam);
		const r = await postMessage(db, sam, a, '', new Date(), {
			poll: { question: 'Pizza or tacos?', options: ['Pizza', 'Tacos'], hours: 24, ...over }
		});
		if (!r.ok) throw new Error(JSON.stringify(r));
		return r.id;
	};

	it('checks a new poll', () => {
		expect(cleanPoll({ question: 'Q', options: ['A'], hours: 1 })).toEqual({
			ok: false,
			problem: 'options'
		});
		expect(cleanPoll({ question: 'Q', options: ['A', 'a'], hours: 1 })).toEqual({
			ok: false,
			problem: 'same'
		});
		expect(cleanPoll({ question: 'Q', options: ['A', 'B'], hours: 200 })).toEqual({
			ok: false,
			problem: 'closes'
		});
		expect(cleanPoll({ question: '', options: ['A', 'B'], hours: 1 })).toEqual({
			ok: false,
			problem: 'question'
		});
	});

	it('holds one vote a person, with counts and first names', async () => {
		const id = await make();
		const a = await room(pat);
		let poll = (await readMessages(db, pat, a)).messages[0].poll!;
		const [pizza, tacos] = poll.options;
		expect((await votePoll(db, pat, a, id, pizza.id)).ok).toBe(true);
		expect((await votePoll(db, pat, a, id, tacos.id)).ok).toBe(true);
		poll = (await readMessages(db, pat, a)).messages[0].poll!;
		expect(poll.voters).toBe(1);
		expect(poll.options.map((o) => [o.label, o.count, o.names, o.mine])).toEqual([
			['Pizza', 0, [], false],
			['Tacos', 1, ['Pat'], true]
		]);
		expect((await votePoll(db, pat, a, id, null)).ok).toBe(true);
		expect((await readMessages(db, pat, a)).messages[0].poll!.voters).toBe(0);
		expect((await listPolls(db, a)).map((p) => p.question)).toEqual(['Pizza or tacos?']);
	});

	it('hides counts until it closes when the maker asks, and closes for the maker', async () => {
		const id = await make({ hideResults: true });
		const a = await room(pat);
		const opt = (await readMessages(db, pat, a)).messages[0].poll!.options[0];
		await votePoll(db, pat, a, id, opt.id);
		let poll = (await readMessages(db, pat, a)).messages[0].poll!;
		expect(poll.options[0]).toMatchObject({ count: null, names: null, mine: true });
		expect(poll.voters).toBe(1);
		expect((await closePoll(db, pat, a, id)).ok).toBe(false);
		expect((await closePoll(db, sam, await room(sam), id)).ok).toBe(true);
		poll = (await readMessages(db, pat, a)).messages[0].poll!;
		expect(poll.closed).toBe(true);
		expect(poll.options[0]).toMatchObject({ count: 1, names: ['Pat'] });
		expect(await votePoll(db, pat, a, id, opt.id)).toEqual({ ok: false, reason: 'closed' });
	});

	it('takes suggestions only when allowed, never a repeat', async () => {
		const closed = await make();
		const a = await room(pat);
		expect(await suggestOption(db, pat, a, closed, 'Curry')).toEqual({
			ok: false,
			reason: 'suggest'
		});
		const open = await make({ suggest: true });
		expect((await suggestOption(db, pat, a, open, 'Curry')).ok).toBe(true);
		expect(await suggestOption(db, pat, a, open, 'curry')).toEqual({ ok: false, reason: 'same' });
		const poll = (await readMessages(db, pat, a)).messages.find((m) => m.id === open)!.poll!;
		expect(poll.options.map((o) => [o.label, o.suggested])).toEqual([
			['Pizza', false],
			['Tacos', false],
			['Curry', true]
		]);
	});
});

describe('event cards', () => {
	async function event() {
		const r = await saveEvent(
			db,
			null,
			{
				team: 'creative',
				title: 'Carol night',
				date: '2099-12-22',
				start: '18:00',
				endTime: null,
				place: 'Hall',
				notes: '',
				roles: [{ id: '', name: 'Photos', needs: 1, jobKey: null }]
			} as Parameters<typeof saveEvent>[2],
			'Jordan'
		);
		if (!r.ok) throw new Error(r.problem);
		return r.event.id;
	}

	it('takes a place through the event path, and keeps Maybe as an answer', async () => {
		const id = await event();
		const a = await room(sam, 'team:creative');
		const r = await postMessage(db, sam, a, 'Who can help?', new Date(), {
			card: { kind: 'event', id }
		});
		if (!r.ok) throw new Error(JSON.stringify(r));
		const forAlex = await room(alex, 'team:creative');
		expect((await answerCard(db, alex, forAlex, r.id, 'maybe', null)).ok).toBe(true);
		let card = (await readMessages(db, alex, forAlex)).messages[0].card!;
		expect(card).toMatchObject({ title: 'Carol night', maybe: ['Alex'], mine: 'maybe', open: 1 });
		expect((await answerCard(db, alex, forAlex, r.id, 'yes', null)).ok).toBe(true);
		card = (await readMessages(db, alex, forAlex)).messages[0].card!;
		expect(card).toMatchObject({ going: ['Alex'], maybe: [], mine: 'yes', open: 0 });
		const place = db.raw
			.prepare(`SELECT person, source FROM event_assignments WHERE archived_at IS NULL`)
			.all();
		expect(place).toEqual([{ person: 'Alex', source: 'taken' }]);
		expect(await answerCard(db, sam, a, r.id, 'yes', null)).toEqual({ ok: false, reason: 'full' });
	});

	it("hides an event from a reader whose team can't see it", async () => {
		const id = await event();
		const a = await room(jordan, 'team:av');
		const r = await postMessage(db, jordan, a, 'For the creative team', new Date(), {
			card: { kind: 'event', id }
		});
		expect(r.ok).toBe(true);
		expect((await readMessages(db, pat, await room(pat))).messages[0].card).toEqual({
			kind: 'event',
			hidden: true
		});
		// Pat cannot point a card at it either.
		expect(
			await postMessage(db, pat, await room(pat), 'x', new Date(), { card: { kind: 'event', id } })
		).toEqual({
			ok: false,
			reason: 'card'
		});
	});
});
