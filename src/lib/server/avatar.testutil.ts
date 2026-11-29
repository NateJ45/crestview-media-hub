// Test-only: tiny placeholder "pictures" for avatar tests. They hold the file headers the app
// reads (type and size) and no image at all: never put a real photo in a test or fixture.

const enc = (s: string) => [...s].map((c) => c.charCodeAt(0));

/** A JPEG header saying `width` x `height`, optionally with an APP1 (EXIF) segment. */
export function fakeJpeg(width: number, height = width, opts: { exif?: boolean } = {}): Uint8Array {
	const exif = opts.exif ? [0xff, 0xe1, 0, 8, ...enc('Exif'), 0, 0] : [];
	return new Uint8Array([
		0xff,
		0xd8,
		...exif,
		...[0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3],
		...[1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1],
		0xff,
		0xd9
	]);
}

const le32 = (n: number) => [n & 255, (n >> 8) & 255, (n >> 16) & 255, (n >>> 24) & 255];
const le24 = (n: number) => le32(n).slice(0, 3);

/** An extended WebP header saying `width` x `height`, optionally with an EXIF chunk. */
export function fakeWebp(width: number, height = width, opts: { exif?: boolean } = {}): Uint8Array {
	const vp8x = [...enc('VP8X'), ...le32(10), 0, 0, 0, 0, ...le24(width - 1), ...le24(height - 1)];
	const exif = opts.exif ? [...enc('EXIF'), ...le32(2), 0, 0] : [];
	const body = [...enc('WEBP'), ...vp8x, ...exif];
	return new Uint8Array([...enc('RIFF'), ...le32(body.length), ...body]);
}

/** Just enough of an R2 bucket for put and delete, remembering what it holds. */
export function memoryBucket() {
	const files = new Map<string, Uint8Array>();
	const bucket = {
		put: async (key: string, bytes: Uint8Array) => void files.set(key, bytes),
		delete: async (keys: string | string[]) => {
			for (const k of [keys].flat()) files.delete(k);
		}
	};
	return { files, bucket: bucket as unknown as R2Bucket };
}
