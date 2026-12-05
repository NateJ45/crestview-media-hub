// Fetch one link preview (build A2, docs/REFERENCE.md "Team chat" "Link previews"). Called only from
// `storePreview` in server/chat.ts, after a message is sent (in `waitUntil`), never on a page GET.
// https only, a public host only, no cookies or credentials sent, redirects followed by hand and
// only to https, a short timeout and a size cap on the page and its picture. Never throws; touches
// no table. The picture comes back as bytes with its real type read from them; the caller strips
// its location and copies it into R2.
import { isPreviewable, readMeta, type PageMeta } from '#lib/chat-preview.js';

export const PREVIEW_TIMEOUT_MS = 4000;
export const MAX_PAGE_BYTES = 512 * 1024;
export const MAX_THUMB_BYTES = 3 * 1024 * 1024;
const MAX_REDIRECTS = 3;

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export interface Fetched {
	url: string;
	meta: PageMeta;
	thumb: {
		bytes: Uint8Array;
		mime: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
	} | null;
}

const UA = 'CrestviewHub-LinkPreview/1.0 (+chat link cards)';

/** Read at most `max` bytes of a body, then stop. */
async function readCapped(res: Response, max: number): Promise<Uint8Array | null> {
	const len = Number(res.headers.get('content-length') ?? 0);
	if (len > max * 4) return null;
	const reader = res.body?.getReader();
	if (!reader) return null;
	const parts: Uint8Array[] = [];
	let total = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done || !value) break;
			const room = max - total;
			parts.push(value.length > room ? value.subarray(0, room) : value);
			total += Math.min(value.length, room);
			if (total >= max) break;
		}
	} finally {
		reader.cancel().catch(() => {});
	}
	const out = new Uint8Array(total);
	let at = 0;
	for (const p of parts) {
		out.set(p, at);
		at += p.length;
	}
	return out;
}

/** One GET with the rules: manual redirects to https only, no credentials, a deadline. */
async function getFollowing(
	url: string,
	f: Fetch,
	accept: string,
	signal: AbortSignal
): Promise<{ res: Response; url: string } | null> {
	let at = url;
	for (let i = 0; i <= MAX_REDIRECTS; i++) {
		if (!isPreviewable(at)) return null;
		const res = await f(at, {
			method: 'GET',
			redirect: 'manual',
			credentials: 'omit',
			headers: { accept, 'user-agent': UA, 'accept-language': 'en' },
			signal
		});
		if (res.status >= 300 && res.status < 400) {
			const next = res.headers.get('location');
			res.body?.cancel().catch(() => {});
			if (!next) return null;
			try {
				at = new URL(next, at).toString();
			} catch {
				return null;
			}
			continue;
		}
		return res.ok ? { res, url: at } : null;
	}
	return null;
}

type ThumbMime = NonNullable<Fetched['thumb']>['mime'];

function pictureType(b: Uint8Array): ThumbMime | null {
	if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47)
		return 'image/png';
	if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
	const a = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
	if (b.length > 12 && a(0, 4) === 'RIFF' && a(8, 4) === 'WEBP') return 'image/webp';
	if (b.length > 6 && /^GIF8[79]a$/.test(a(0, 6))) return 'image/gif';
	return null;
}

/** The page's card facts and its picture, or null when anything is off. Never throws. */
export async function fetchPreview(
	url: string,
	f: Fetch = (i, init) => fetch(i, init),
	timeoutMs = PREVIEW_TIMEOUT_MS
): Promise<Fetched | null> {
	if (!isPreviewable(url)) return null;
	const ctl = new AbortController();
	const timer = setTimeout(() => ctl.abort(), timeoutMs);
	try {
		const page = await getFollowing(url, f, 'text/html,application/xhtml+xml', ctl.signal);
		if (!page) return null;
		const type = (page.res.headers.get('content-type') ?? '').toLowerCase();
		if (!type.includes('text/html') && !type.includes('application/xhtml')) {
			page.res.body?.cancel().catch(() => {});
			return null;
		}
		const bytes = await readCapped(page.res, MAX_PAGE_BYTES);
		if (!bytes) return null;
		const meta = readMeta(new TextDecoder().decode(bytes), page.url);
		if (!meta.title && !meta.description) return null;
		let thumb: Fetched['thumb'] = null;
		if (meta.image) {
			const pic = await getFollowing(meta.image, f, 'image/*', ctl.signal).catch(() => null);
			if (pic) {
				const b = await readCapped(pic.res, MAX_THUMB_BYTES + 1);
				const mime = b && b.length <= MAX_THUMB_BYTES ? pictureType(b) : null;
				if (b && mime) thumb = { bytes: b, mime };
			}
		}
		return { url: page.url, meta, thumb };
	} catch {
		return null;
	} finally {
		clearTimeout(timer);
	}
}
