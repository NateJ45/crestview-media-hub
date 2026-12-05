// Video review over the real migrations (node:sqlite) and an in-memory R2. Placeholder MP4s only
// (mp4.testutil.ts), placeholder names only: never real footage or people.
import { beforeEach, describe, expect, it } from 'vitest';
import { can } from '#lib/capabilities.js';
import {
	REVIEW_LIMITS,
	cleanBody,
	cleanTimes,
	currentThread,
	markerSpan,
	parseTimecode,
	reviewLine,
	standing,
	threadsOf,
	timecode,
	type ReviewComment
} from '#lib/video-review.js';
import { KIND_META } from '#lib/notices.js';
import { PUSH_SOURCES } from './push';
import { memoryD1 } from './d1-sqlite.testutil';
import { createMedia, createVideo } from './media';
import { fakeJpeg, fakeMp4 } from './mp4.testutil';
import { FOR_YOU_SOURCES } from './for-you';
import {
	addComment,
	addVersion,
	archiveReview,
	createReview,
	decide,
	getReview,
	isReviewVideo,
	listComments,
	listReviews,
	noticesFor,
	openCounts,
	retractComment,
	reviewsForMedia,
	setResolved
} from './video-review';

function memoryR2() {
	return {
		async put() {
			return {};
		}
	} as unknown as R2Bucket;
}

let db: ReturnType<typeof memoryD1>;
const sam = { key: 'Sam Example', first: 'Sam' };
const pat = { key: 'Pat Example', first: 'Pat' };
const jo = { key: 'Jo Example', first: 'Jo' };

async function clip(id: string, seconds = 60) {
	const r = await createVideo(
		db,
		memoryR2(),
		{
			name: id,
			file: { bytes: fakeMp4({ seconds }), mime: 'video/mp4' },
			fields: { alt: 'A placeholder video' },
			id
		},
		'Sam Example'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media.id;
}

async function started(title = 'Advent promo') {
	const r = await createReview(db, { title, mediaId: await clip('cut-1') }, sam);
	if (!r.ok) throw new Error(r.problem);
	return (await getReview(db, r.id))!;
}

beforeEach(() => {
	db = memoryD1();
});

describe('time codes and cleaning (pure)', () => {
	it('formats and parses time codes', () => {
		expect(timecode(83500)).toBe('1:23');
		expect(timecode(3725000)).toBe('1:02:05');
		expect(parseTimecode('1:23')).toBe(83000);
		expect(parseTimecode('83')).toBe(83000);
		expect(parseTimecode('abc')).toBeNull();
		expect(parseTimecode('1:2:3:4')).toBeNull();
	});
	it('keeps comment text plain and bounded', () => {
		expect(cleanBody('  hi\u0000 there\r\n\r\n\r\n\r\nok ')).toBe('hi there\n\nok');
		expect(cleanBody('x'.repeat(5000)).length).toBe(REVIEW_LIMITS.body);
	});
	it('checks a time and a range against the length', () => {
		expect(cleanTimes('5000', '', 60000)).toEqual({ ok: true, atMs: 5000, endMs: null });
		expect(cleanTimes('5000', '9000', 60000)).toEqual({ ok: true, atMs: 5000, endMs: 9000 });
		expect(cleanTimes('', '', 60000)).toEqual({ ok: true, atMs: null, endMs: null });
		expect(cleanTimes('9000', '5000', 60000).ok).toBe(false);
		expect(cleanTimes('99000', '', 60000).ok).toBe(false);
		expect(cleanTimes('', '5000', 60000).ok).toBe(false);
		expect(cleanTimes('nope', '', 60000).ok).toBe(false);
	});
	it('places markers and threads in video order', () => {
		expect(markerSpan({ atMs: 15000, endMs: 30000 }, 60000)).toEqual({ left: 25, width: 25 });
		expect(markerSpan({ atMs: null, endMs: null }, 60000)).toBeNull();
		const c = (id: string, atMs: number | null, parentId: string | null = null): ReviewComment => ({
			id,
			versionId: 'v',
			parentId,
			who: 'Sam',
			mine: false,
			atMs,
			endMs: null,
			body: id,
			createdAt: `2026-12-04T10:00:0${id.length}Z`,
			resolved: false
		});
		const t = threadsOf([
			c('late', 9000),
			c('general', null),
			c('early', 1000),
			c('r1', null, 'early')
		]);
		expect(t.map((x) => x.top.id)).toEqual(['early', 'late', 'general']);
		expect(t[0].replies.map((r) => r.id)).toEqual(['r1']);
		expect(currentThread(t, 5000)).toBe('early');
		expect(
			standing([
				{ n: 1, decision: 'changes' },
				{ n: 2, decision: 'approved' }
			])
		).toBe('approved');
		expect(reviewLine('approved', 2)).toBe('Version 2 is approved');
	});
});

describe('starting reviews and versions', () => {
	it('starts a review on a library video and adds later versions', async () => {
		const r = await started();
		expect(r.versions.map((v) => v.n)).toEqual([1]);
		const v2 = await addVersion(
			db,
			r.id,
			{ mediaId: await clip('cut-2'), note: 'Tighter ending' },
			sam
		);
		expect(v2).toMatchObject({ ok: true, n: 2 });
		expect((await getReview(db, r.id))!.versions.map((v) => v.n)).toEqual([1, 2]);
		expect((await listReviews(db)).length).toBe(1);
	});
	it('needs a title and a real library video, not a picture', async () => {
		const id = await clip('cut-x');
		expect(await createReview(db, { title: '  ', mediaId: id }, sam)).toEqual({
			ok: false,
			problem: 'no-title'
		});
		expect(await createReview(db, { title: 'T', mediaId: 'nope' }, sam)).toEqual({
			ok: false,
			problem: 'missing'
		});
		const pic = await createMedia(
			db,
			{ put: async () => ({}) } as unknown as R2Bucket,
			{
				name: 'pic',
				files: [{ width: 1280, bytes: fakeJpeg(1280, 720), mime: 'image/jpeg' }],
				fields: { alt: 'A placeholder picture' }
			},
			'Sam Example'
		);
		if (!pic.ok) throw new Error(pic.problem);
		expect(await createReview(db, { title: 'T', mediaId: pic.media.id }, sam)).toEqual({
			ok: false,
			problem: 'not-video'
		});
	});
	it('puts a review away without deleting anything', async () => {
		const r = await started();
		expect(await archiveReview(db, r.id, jo)).toBe(true);
		expect(await getReview(db, r.id)).toBeNull();
		const kept = await db
			.prepare(`SELECT COUNT(*) AS n FROM video_versions`)
			.first<{ n: number }>();
		expect(kept!.n).toBe(1);
		expect(await isReviewVideo(db, 'cut-1')).toBe(false);
	});
});

describe('comments', () => {
	it('pins a comment to a moment or a range, plain text, with first names only shown', async () => {
		const r = await started();
		const v = r.versions[0];
		const a = await addComment(
			db,
			v.id,
			{ body: '<b>Cut here</b>', atMs: 12000, endMs: 15000 },
			pat
		);
		const b = await addComment(db, v.id, { body: 'Great overall' }, pat);
		expect(a.ok && b.ok).toBe(true);
		const list = await listComments(db, v.id, 'Pat Example');
		const first = list.find((c) => c.atMs === 12000)!;
		expect(first).toMatchObject({ body: '<b>Cut here</b>', endMs: 15000, who: 'Pat', mine: true });
		expect(list.find((c) => c.atMs === null)!.body).toBe('Great overall');
		// Another viewer: not "mine", and the stored person key is never in the shape.
		const other = await listComments(db, v.id, 'Sam Example');
		expect(other.every((c) => !c.mine)).toBe(true);
		expect(JSON.stringify(other)).not.toContain('Example');
	});
	it('refuses empty text and times outside the video', async () => {
		const v = (await started()).versions[0];
		expect(await addComment(db, v.id, { body: '   ' }, pat)).toEqual({
			ok: false,
			problem: 'no-body'
		});
		expect(await addComment(db, v.id, { body: 'x', atMs: 999999 }, pat)).toEqual({
			ok: false,
			problem: 'bad-time'
		});
		expect(await addComment(db, 'nope', { body: 'x' }, pat)).toEqual({
			ok: false,
			problem: 'missing'
		});
	});
	it('replies to a top comment only, with no time of its own', async () => {
		const v = (await started()).versions[0];
		const top = await addComment(db, v.id, { body: 'Fix this', atMs: 3000 }, pat);
		if (!top.ok) throw new Error();
		const rep = await addComment(db, v.id, { body: 'Done', atMs: 9000, parentId: top.id }, sam);
		if (!rep.ok) throw new Error();
		const again = await addComment(db, v.id, { body: 'Nested', parentId: rep.id }, sam);
		expect(again).toEqual({ ok: false, problem: 'missing' });
		const reply = (await listComments(db, v.id, ''))!.find((c) => c.id === rep.id)!;
		expect(reply).toMatchObject({ parentId: top.id, atMs: null });
	});
	it('resolves and reopens, and counts only open top-level comments', async () => {
		const v = (await started()).versions[0];
		const a = await addComment(db, v.id, { body: 'One', atMs: 1000 }, pat);
		await addComment(db, v.id, { body: 'Two', atMs: 2000 }, pat);
		if (!a.ok) throw new Error();
		expect((await openCounts(db)).get(v.id)).toBe(2);
		expect(await setResolved(db, a.id, true, sam)).toEqual({ ok: true });
		expect((await openCounts(db)).get(v.id)).toBe(1);
		await setResolved(db, a.id, false, sam);
		expect((await openCounts(db)).get(v.id)).toBe(2);
	});
	it('lets the author or a leader take a comment back, never anyone else, and never deletes', async () => {
		const v = (await started()).versions[0];
		const a = await addComment(db, v.id, { body: 'Mine', atMs: 1000 }, pat);
		if (!a.ok) throw new Error();
		expect(await retractComment(db, a.id, jo, false)).toEqual({ ok: false, problem: 'missing' });
		expect(await retractComment(db, a.id, pat, false)).toEqual({ ok: true });
		expect((await listComments(db, v.id, '')).length).toBe(0);
		const kept = await db
			.prepare(`SELECT COUNT(*) AS n FROM video_comments`)
			.first<{ n: number }>();
		expect(kept!.n).toBe(1);
		const b = await addComment(db, v.id, { body: 'Other', atMs: 2000 }, pat);
		if (!b.ok) throw new Error();
		expect(await retractComment(db, b.id, jo, true)).toEqual({ ok: true });
	});
	it('refuses comments on an archived review', async () => {
		const r = await started();
		await archiveReview(db, r.id, jo);
		expect(await addComment(db, r.versions[0].id, { body: 'Late' }, pat)).toEqual({
			ok: false,
			problem: 'missing'
		});
	});
});

describe('the decision', () => {
	it('marks the newest version only, and a new version starts waiting', async () => {
		const r = await started();
		const v1 = r.versions[0];
		expect(await decide(db, v1.id, 'changes', jo)).toEqual({ ok: true });
		const v2 = await addVersion(db, r.id, { mediaId: await clip('cut-2') }, sam);
		if (!v2.ok) throw new Error();
		expect(await decide(db, v1.id, 'approved', jo)).toEqual({ ok: false, problem: 'not-latest' });
		const now = (await getReview(db, r.id))!;
		expect(now.versions.map((v) => v.decision)).toEqual(['changes', 'pending']);
		expect(await decide(db, v2.versionId, 'approved', jo)).toEqual({ ok: true });
		const done = (await getReview(db, r.id))!.versions[1];
		expect(done).toMatchObject({ decision: 'approved', decidedBy: 'Jo' });
		await decide(db, v2.versionId, 'pending', jo);
		expect((await getReview(db, r.id))!.versions[1].decidedBy).toBeNull();
	});
	it('tells the social desk about the newest version of a review for a video', async () => {
		const r = await started();
		await decide(db, r.versions[0].id, 'approved', jo);
		const found = await reviewsForMedia(db, ['cut-1', 'unrelated']);
		expect([...found.keys()]).toEqual(['cut-1']);
		expect(found.get('cut-1')).toMatchObject({ decision: 'approved', version: 1 });
		// A newer version supersedes: the old video no longer carries "approved".
		await addVersion(db, r.id, { mediaId: await clip('cut-2') }, sam);
		expect((await reviewsForMedia(db, ['cut-1'])).size).toBe(0);
		expect((await reviewsForMedia(db, ['cut-2'])).get('cut-2')!.decision).toBe('pending');
	});
	it('marks the video as served to review people while its review is live', async () => {
		const r = await started();
		expect(await isReviewVideo(db, 'cut-1')).toBe(true);
		expect(await isReviewVideo(db, 'other')).toBe(false);
		await archiveReview(db, r.id, jo);
		expect(await isReviewVideo(db, 'cut-1')).toBe(false);
	});
});

describe('For you and who may do what', () => {
	it("tells the version's author about comments and the answer, never who said what", async () => {
		const r = await started();
		const v = r.versions[0];
		await addComment(db, v.id, { body: 'A secret opinion', atMs: 2000 }, pat);
		await addComment(db, v.id, { body: 'My own note', atMs: 3000 }, sam);
		await decide(db, v.id, 'changes', jo);
		const list = await noticesFor(db, 'Sam Example', '2000-01-01');
		const comments = list.find((n) => n.kind === 'comments')!;
		expect(comments).toMatchObject({ count: 1, title: 'Advent promo', version: 1 });
		expect(list.find((n) => n.kind === 'decision')!.decision).toBe('changes');
		expect(JSON.stringify(list)).not.toContain('secret');
		// Pat added nothing, so Pat hears nothing.
		expect(await noticesFor(db, 'Pat Example', '2000-01-01')).toEqual([]);
		// A new comment is a new unread item (the key moves with the count).
		await addComment(db, v.id, { body: 'More', atMs: 4000 }, pat);
		const again = (await noticesFor(db, 'Sam Example', '2000-01-01')).find(
			(n) => n.kind === 'comments'
		)!;
		expect(again.key).not.toBe(comments.key);
	});
	it('is hub only: no push, behind reviews.read', () => {
		expect(KIND_META.review.push).toBeFalsy();
		expect(PUSH_SOURCES.map((s) => s.kind)).not.toContain('review');
		expect(FOR_YOU_SOURCES.find((s) => s.kind === 'review')?.cap).toBe('reviews.read');
	});
	it('lets Creative members comment and leaders approve, never an AV-only volunteer', () => {
		expect(can('creative:member', 'reviews.read')).toBe(true);
		expect(can('creative:member', 'reviews.approve')).toBe(false);
		expect(can('creative:lead', 'reviews.approve')).toBe(true);
		expect(can('volunteer', 'reviews.read')).toBe(false);
		expect(can('worship:lead', 'reviews.read')).toBe(false);
	});
});
