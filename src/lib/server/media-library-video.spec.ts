// Videos in the media library over the real migrations (node:sqlite) and an in-memory R2:
// storing, posters, and the release gate public pages go through (resolveVideo). Placeholder
// MP4s and JPEG headers only (mp4.testutil.ts): never real footage.
import { beforeEach, describe, expect, it } from 'vitest';
import { memoryD1 } from './d1-sqlite.testutil';
import {
	createMedia,
	createVideo,
	listMedia,
	posterKey,
	resolveVideo,
	saveMedia,
	setPoster,
	videoKey,
	videoPoster
} from './media';
import { libraryPhotosFor } from './public-pages';
import { fakeJpeg, fakeMp4 } from './mp4.testutil';
import type { PageMeta } from '#lib/blocks/types.js';

function memoryR2() {
	const store = new Map<string, { bytes: Uint8Array; type?: string }>();
	return {
		store,
		async put(key: string, bytes: Uint8Array, opts?: { httpMetadata?: { contentType?: string } }) {
			store.set(key, { bytes, type: opts?.httpMetadata?.contentType });
			return {};
		}
	} as unknown as R2Bucket & { store: typeof store };
}

let db: ReturnType<typeof memoryD1>;
let r2: ReturnType<typeof memoryR2>;
beforeEach(() => {
	db = memoryD1();
	r2 = memoryR2();
});

const released = { alt: 'The choir sings at the 9:30', releaseOnFile: true, releaseBy: 'Jess' };

async function video(
	opts: {
		fields?: Record<string, unknown>;
		poster?: Parameters<typeof createVideo>[2]['poster'];
	} = {},
	id = 'choir-loop'
) {
	const r = await createVideo(
		db,
		r2,
		{
			name: 'Choir loop.mp4',
			file: { bytes: fakeMp4({ width: 1920, height: 1080, seconds: 9 }), mime: 'video/mp4' },
			poster: opts.poster,
			fields: { ...released, ...opts.fields },
			id
		},
		'Sam'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
}

async function picture(id: string, fields: Record<string, unknown> = released) {
	const r = await createMedia(
		db,
		r2,
		{
			name: `${id}.jpg`,
			files: [{ width: 1200, bytes: fakeJpeg(1200, 800), mime: 'image/jpeg' }],
			fields,
			id
		},
		'Sam'
	);
	if (!r.ok) throw new Error(r.problem);
	return r.media;
}

describe('createVideo', () => {
	it('stores the MP4 and reads its size and length from the file', async () => {
		const m = await video();
		expect(m).toMatchObject({
			kind: 'video',
			mime: 'video/mp4',
			width: 1920,
			height: 1080,
			duration: 9,
			sizes: [],
			poster: null
		});
		expect(r2.store.get(videoKey('choir-loop'))?.type).toBe('video/mp4');
	});

	it('refuses the wrong type, a fake MP4, another codec and anything over 20 MB', async () => {
		const send = (bytes: Uint8Array, mime = 'video/mp4') =>
			createVideo(db, r2, { name: 'x.mp4', file: { bytes, mime }, fields: released }, 'Sam');
		expect(await send(fakeMp4(), 'video/quicktime')).toEqual({ ok: false, problem: 'type' });
		expect(await send(fakeJpeg())).toEqual({ ok: false, problem: 'video-mismatch' });
		expect(await send(fakeMp4({ codec: 'hvc1' }))).toEqual({ ok: false, problem: 'codec' });
		expect(await send(fakeMp4({ payload: 20_000_001 }))).toEqual({
			ok: false,
			problem: 'video-too-big'
		});
		expect(r2.store.size).toBe(0);
	});

	it('keeps a JPEG poster sent with it, or points at a library picture', async () => {
		const own = await video({ poster: { bytes: fakeJpeg(), mime: 'image/jpeg' } }, 'own-still');
		expect(own.poster).toBe('own');
		expect(r2.store.get(posterKey('own-still'))?.type).toBe('image/jpeg');
		expect(await videoPoster(db, own)).toEqual({
			src: '/media/own-still/poster.jpg',
			width: 1920,
			height: 1080
		});

		await picture('choir-still');
		const linked = await video({ poster: { id: 'choir-still' } }, 'linked-still');
		expect(linked.poster).toBe('choir-still');
		expect((await videoPoster(db, linked))?.src).toBe('/media/choir-still/1200.jpg');
	});

	it('refuses a poster that is not a JPEG or not a library picture', async () => {
		const bad = (poster: Parameters<typeof createVideo>[2]['poster']) =>
			createVideo(
				db,
				r2,
				{ name: 'x.mp4', file: { bytes: fakeMp4(), mime: 'video/mp4' }, poster, fields: released },
				'Sam'
			);
		expect(await bad({ bytes: fakeMp4(), mime: 'image/jpeg' })).toEqual({
			ok: false,
			problem: 'poster'
		});
		expect(await bad({ id: 'not-there' })).toEqual({ ok: false, problem: 'poster' });
		await video({}, 'other-video');
		expect(await bad({ id: 'other-video' })).toEqual({ ok: false, problem: 'poster' });
	});
});

describe('setPoster', () => {
	it('changes the still and refuses the video as its own poster', async () => {
		await picture('still-a');
		await video();
		const r = await setPoster(db, r2, 'choir-loop', { id: 'still-a' }, 'Pat');
		expect(r.ok && r.media.poster).toBe('still-a');
		expect(await setPoster(db, r2, 'choir-loop', { id: 'choir-loop' }, 'Pat')).toEqual({
			ok: false,
			problem: 'poster'
		});
		const none = await setPoster(db, r2, 'choir-loop', null, 'Pat');
		expect(none.ok && none.media.poster).toBeNull();
	});
});

describe('resolveVideo (the public gate)', () => {
	it('gives src, poster and size for a released video', async () => {
		await video({ poster: { bytes: fakeJpeg(), mime: 'image/jpeg' } });
		expect(await resolveVideo(db, 'media:choir-loop')).toMatchObject({
			src: '/media/choir-loop/video.mp4',
			poster: '/media/choir-loop/poster.jpg',
			width: 1920,
			height: 1080,
			duration: 9,
			alt: 'The choir sings at the 9:30'
		});
	});

	it('gives null until the release is ticked and someone is named', async () => {
		await video({ fields: { releaseOnFile: false, releaseBy: '' } });
		expect(await resolveVideo(db, 'media:choir-loop')).toBeNull();
		await saveMedia(db, 'choir-loop', { releaseOnFile: true, releaseBy: 'Jess' }, 'Sam');
		expect(await resolveVideo(db, 'media:choir-loop')).not.toBeNull();
		await saveMedia(db, 'choir-loop', { releaseOnFile: false }, 'Sam');
		expect(await resolveVideo(db, 'media:choir-loop')).toBeNull();
	});

	it('gives null for a picture, a missing id or a malformed ref', async () => {
		await picture('just-a-photo');
		expect(await resolveVideo(db, 'media:just-a-photo')).toBeNull();
		expect(await resolveVideo(db, 'media:nothing-here')).toBeNull();
		expect(await resolveVideo(db, 'choir-loop')).toBeNull();
		expect(await resolveVideo(db, null)).toBeNull();
	});

	it('drops a library poster that has no release of its own', async () => {
		await picture('unreleased-still', { alt: 'A still' });
		await video({ poster: { id: 'unreleased-still' } });
		const v = await resolveVideo(db, 'media:choir-loop');
		expect(v?.src).toBe('/media/choir-loop/video.mp4');
		expect(v?.poster).toBeNull();
	});
});

describe('videos and pictures stay apart', () => {
	it('lists by kind and never hands a video to a photo slot', async () => {
		await picture('a-photo');
		await video();
		expect((await listMedia(db, { kind: 'image' })).map((m) => m.id)).toEqual(['a-photo']);
		expect((await listMedia(db, { kind: 'video' })).map((m) => m.id)).toEqual(['choir-loop']);
		expect(await listMedia(db)).toHaveLength(2);
		const meta = {
			slug: 'test',
			title: 'Test',
			seo: { title: '', description: '', image: null },
			blocks: [{ type: 'photo', photo: 'media:choir-loop' }]
		} as unknown as PageMeta;
		expect(await libraryPhotosFor(db, meta)).toEqual({});
	});
});
