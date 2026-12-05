import { describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import { gpsJpeg } from './gps-jpeg.testutil';
import { hasLocation } from './strip-location';
import { getEvent, listEvents } from './events';
import { listShoots } from './shoots';
import {
	archiveRequest,
	assignRequest,
	deliveredFor,
	getRequest,
	listMine,
	makeDraftEvent,
	makeShoot,
	moveRequest,
	newRequestsForQueue,
	requestFile,
	sendRequest,
	withdrawRequest
} from './media-requests';
import {
	canMakeEvent,
	cleanRequestInput,
	dueWords,
	eventWords,
	firstName
} from '#lib/media-requests.js';

const ok = (kind: string, extra: Record<string, unknown> = {}) => ({
	kind,
	title: 'Youth night',
	eventDate: '2026-12-20',
	...extra
});
const sam = { key: 'Sam Example', name: 'Sam Example' };

function fakeBucket() {
	const store = new Map<string, Uint8Array>();
	const bucket = {
		async put(key: string, bytes: Uint8Array) {
			store.set(key, bytes);
			return {};
		},
		async get(key: string) {
			const b = store.get(key);
			return b ? { body: new Blob([b as BlobPart]).stream() } : null;
		}
	} as unknown as R2Bucket;
	return { store, bucket };
}

describe('cleanRequestInput', () => {
	it('needs a kind and a title', () => {
		expect(cleanRequestInput({ title: 'x' })).toEqual({ ok: false, problem: 'kind' });
		expect(cleanRequestInput({ kind: 'graphic', title: ' ' })).toEqual({
			ok: false,
			problem: 'title'
		});
	});
	it('photos and AV need an event day; the others do not', () => {
		expect(cleanRequestInput({ kind: 'av', title: 'x' })).toEqual({
			ok: false,
			problem: 'event-needed'
		});
		expect(cleanRequestInput({ kind: 'graphic', title: 'x' }).ok).toBe(true);
	});
	it('checks the days, the time and the lengths', () => {
		expect(cleanRequestInput({ kind: 'graphic', title: 'x', due: '2026-02-31' })).toEqual({
			ok: false,
			problem: 'due'
		});
		expect(cleanRequestInput(ok('av', { eventTime: '25:00' }))).toEqual({
			ok: false,
			problem: 'event-time'
		});
		expect(cleanRequestInput(ok('av', { room: 'x'.repeat(81) }))).toEqual({
			ok: false,
			problem: 'room-long'
		});
	});
});

describe('words', () => {
	it('due is calm and gone once delivered', () => {
		expect(dueWords({ due: '2026-12-05', stage: 'new' }, '2026-12-04').words).toBe(
			'Wanted tomorrow'
		);
		expect(dueWords({ due: '2026-12-01', stage: 'new' }, '2026-12-04').state).toBe('passed');
		expect(dueWords({ due: '2026-12-01', stage: 'delivered' }, '2026-12-04').words).toBe('');
		expect(dueWords({ due: null, stage: 'new' }, '2026-12-04').state).toBe('none');
	});
	it('event line and first name', () => {
		expect(eventWords({ eventDate: '2026-12-20', eventTime: '18:30', room: 'Hall' })).toBe(
			'20 Dec, 18:30, Hall'
		);
		expect(firstName('Sam Example')).toBe('Sam');
	});
});

describe('sending and reading', () => {
	it('stores the request for the signed-in person, first name only for leaders', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		expect(r.request.requesterName).toBe('Sam');
		expect(r.request.stage).toBe('new');
		expect((await listMine(db, sam.key)).map((x) => x.id)).toEqual([r.request.id]);
		expect(await listMine(db, 'Pat Other')).toEqual([]);
	});

	it('strips location from a picture before it is stored, and refuses other files', async () => {
		const db = memoryD1();
		const { bucket, store } = fakeBucket();
		const bytes = gpsJpeg();
		expect(hasLocation('image/jpeg', bytes)).toBe(true);
		const r = await sendRequest(db, bucket, ok('graphic'), [{ name: 'a.jpg', bytes }], sam);
		expect(r.ok).toBe(true);
		if (!r.ok) return;
		const stored = [...store.values()][0];
		expect(hasLocation('image/jpeg', stored)).toBe(false);
		const f = await requestFile(db, bucket, r.request.files[0].id);
		expect(f?.requesterKey).toBe(sam.key);
		const bad = await sendRequest(
			db,
			bucket,
			ok('graphic'),
			[{ name: 'a.txt', bytes: new TextEncoder().encode('hello') }],
			sam
		);
		expect(bad).toEqual({ ok: false, problem: 'file-type' });
		expect((await listMine(db, sam.key)).length).toBe(1);
	});

	it('refuses too many pictures', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const f = { name: 'a.jpg', bytes: gpsJpeg() };
		const r = await sendRequest(db, bucket, ok('graphic'), [f, f, f, f], sam);
		expect(r).toEqual({ ok: false, problem: 'file-many' });
	});

	it('the audit holds ids and counts, never the title', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		await sendRequest(db, bucket, ok('graphic', { title: 'Secret surprise party' }), [], sam);
		const { results } = await db.prepare(`SELECT detail FROM audit`).all<{ detail: string }>();
		expect(results.map((a) => a.detail).join('')).not.toMatch(/Secret|Sam/);
	});
});

describe('withdraw', () => {
	it('only the person, only while new', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!r.ok) throw new Error('send');
		expect(await withdrawRequest(db, r.request.id, 'Pat Other')).toBe(false);
		await moveRequest(db, r.request.id, 'accepted', 'Lee');
		expect(await withdrawRequest(db, r.request.id, sam.key)).toBe(false);
		const again = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!again.ok) throw new Error('send');
		expect(await withdrawRequest(db, again.request.id, sam.key)).toBe(true);
		expect((await listMine(db, sam.key)).map((x) => x.id)).toEqual([r.request.id]);
	});
});

describe('the board', () => {
	it('any stage to any other, guarded by the stage it leaves', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!r.ok) throw new Error('send');
		const id = r.request.id;
		expect(await moveRequest(db, id, 'doing', 'Lee')).toEqual({ ok: true });
		expect(await moveRequest(db, id, 'new', 'Lee')).toEqual({ ok: true });
		const stale = await moveRequest(db, id, 'delivered', 'Lee', { from: 'accepted' });
		expect(stale.ok).toBe(false);
		expect((await getRequest(db, id))?.stage).toBe('new');
		expect((await moveRequest(db, id, 'nope', 'Lee')).ok).toBe(false);
		expect((await moveRequest(db, 'missing', 'new', 'Lee')).ok).toBe(false);
	});

	it('a note is kept when a later move has none', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!r.ok) throw new Error('send');
		await moveRequest(db, r.request.id, 'delivered', 'Lee', { answer: 'In the shared folder.' });
		await moveRequest(db, r.request.id, 'doing', 'Lee');
		expect((await getRequest(db, r.request.id))?.answer).toBe('In the shared folder.');
	});

	it('assigns only someone from the list, and can clear', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!r.ok) throw new Error('send');
		const id = r.request.id;
		expect((await assignRequest(db, id, 'Stranger', ['Lee Example'], 'Lee')).ok).toBe(false);
		expect((await assignRequest(db, id, 'Lee Example', ['Lee Example'], 'Lee')).ok).toBe(true);
		expect((await getRequest(db, id))?.assignee).toBe('Lee Example');
		await assignRequest(db, id, '', ['Lee Example'], 'Lee');
		expect((await getRequest(db, id))?.assignee).toBeNull();
	});

	it('archive hides it from the board and from the person', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!r.ok) throw new Error('send');
		expect(await archiveRequest(db, r.request.id, 'Lee')).toBe(true);
		expect(await listMine(db, sam.key)).toEqual([]);
		expect(await newRequestsForQueue(db)).toEqual([]);
		// Never deleted.
		expect(await getRequest(db, r.request.id)).not.toBeNull();
	});
});

describe('Needs you and For you', () => {
	it('new requests are in the queue until moved; delivered shows for the requester only', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!r.ok) throw new Error('send');
		expect((await newRequestsForQueue(db)).map((q) => q.id)).toEqual([r.request.id]);
		await moveRequest(db, r.request.id, 'delivered', 'Lee');
		expect(await newRequestsForQueue(db)).toEqual([]);
		expect(await deliveredFor(db, sam.key, '2000-01-01T00:00:00Z')).toHaveLength(1);
		expect(await deliveredFor(db, 'Pat Other', '2000-01-01T00:00:00Z')).toEqual([]);
	});
});

describe('making a draft event and a shoot', () => {
	it('an AV request makes ONE draft event, never published, linked once', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(
			db,
			bucket,
			ok('av', { eventTime: '18:30', room: 'Hall' }),
			[],
			sam
		);
		if (!r.ok) throw new Error('send');
		const made = await makeDraftEvent(db, r.request.id, 'Lee');
		expect(made.ok).toBe(true);
		if (!made.ok) return;
		const ev = await getEvent(db, made.id);
		expect(ev?.draft).toBe(true);
		expect(ev?.team).toBe('av');
		expect(ev?.place).toBe('Hall');
		expect(ev?.roles).toEqual([]);
		// Drafts stay out of the normal list.
		expect((await listEvents(db, {})).map((e) => e.id)).not.toContain(made.id);
		const again = await makeDraftEvent(db, r.request.id, 'Lee');
		expect(again.ok).toBe(false);
		expect((await listEvents(db, { includeDrafts: true })).length).toBe(1);
		expect(canMakeEvent((await getRequest(db, r.request.id))!)).toBe(false);
	});

	it('only an AV request with an event day makes an event', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('graphic'), [], sam);
		if (!r.ok) throw new Error('send');
		expect((await makeDraftEvent(db, r.request.id, 'Lee')).ok).toBe(false);
		expect((await makeShoot(db, r.request.id, 'Lee')).ok).toBe(false);
	});

	it('a photo request makes ONE shoot through the shoot board, linked once', async () => {
		const db = memoryD1();
		const { bucket } = fakeBucket();
		const r = await sendRequest(db, bucket, ok('photos', { details: 'Group shot' }), [], sam);
		if (!r.ok) throw new Error('send');
		const made = await makeShoot(db, r.request.id, 'Lee');
		expect(made.ok).toBe(true);
		const shoots = await listShoots(db);
		expect(shoots).toHaveLength(1);
		expect(shoots[0].kind).toBe('photo');
		expect(shoots[0].claims).toEqual([]);
		expect((await makeShoot(db, r.request.id, 'Lee')).ok).toBe(false);
		expect(await listShoots(db)).toHaveLength(1);
	});
});
