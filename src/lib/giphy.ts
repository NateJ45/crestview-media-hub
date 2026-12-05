// GIF search from Giphy (docs/CHAT-PLAN.md step 6, docs/REFERENCE.md "Team chat"). Pure helpers shared by the
// server proxy and the screens: the Giphy media-host allowlist (the same idea as isSubsplashUrl),
// the message token a picked GIF is stored as, and the one place that turns a token back into a URL.
// A message holds only `[giphy:<host>/<path>@<w>x<h>]`; the reader rebuilds https://<host>/media/<path>
// from validated parts, so nothing a client types can point a picture anywhere but a Giphy media host.

/** Longest search words kept (after trimming), and how many results one request asks for. */
export const GIPHY_MAX_QUERY = 50;
export const GIPHY_PAGE = 24;
export const GIPHY_MAX_OFFSET = 96;

/** The Giphy media hosts a GIF may load from: `m` is media.giphy.com, `0` to `4` are media0 to media4. */
const HOST_CODES: Record<string, string> = {
	m: 'media.giphy.com',
	'0': 'media0.giphy.com',
	'1': 'media1.giphy.com',
	'2': 'media2.giphy.com',
	'3': 'media3.giphy.com',
	'4': 'media4.giphy.com'
};

const HOST_TO_CODE = Object.fromEntries(Object.entries(HOST_CODES).map(([c, h]) => [h, c]));

/** A Giphy GIF id: letters and digits only. */
export const isGiphyId = (v: unknown): v is string =>
	typeof v === 'string' && /^[A-Za-z0-9]{5,40}$/.test(v);

const PATH_SHAPE = /^(?:[A-Za-z0-9._=~-]{1,160}\/){0,3}[A-Za-z0-9._=~-]{1,160}\.(?:webp|gif)$/;
/** A media path of plain segments: no "." or ".." to climb out of /media/. */
const goodPath = (p: string) =>
	PATH_SHAPE.test(p) && !p.split('/').some((x) => x === '.' || x === '..');

/** The part of a token between `[giphy:` and `]`, as the reader's regex accepts it. */
export const GIPHY_REF_RE = /^([m0-4])\/([A-Za-z0-9._=~/-]{3,300})@(\d{1,4})x(\d{1,4})$/;

/** True for an https Giphy media URL: allowed host, no credentials, no port. */
export function isGiphyMediaUrl(value: unknown): value is string {
	if (typeof value !== 'string' || value.length > 2000) return false;
	try {
		const u = new URL(value);
		if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
		return u.hostname.toLowerCase() in HOST_TO_CODE;
	} catch {
		return false;
	}
}

/** The message token for a rendition URL and its size, or null when the URL is not Giphy media. */
export function giphyRefOf(url: unknown, width: number, height: number): string | null {
	if (!isGiphyMediaUrl(url)) return null;
	const u = new URL(url);
	const m = /^\/media\/(.+)$/.exec(u.pathname);
	const w = Math.round(width);
	const h = Math.round(height);
	if (!m || !goodPath(m[1]) || w < 1 || w > 9999 || h < 1 || h > 9999) return null;
	return `${HOST_TO_CODE[u.hostname.toLowerCase()]}/${m[1]}@${w}x${h}`;
}

export const giphyToken = (ref: string) => `[giphy:${ref}]`;

export interface GiphyPicture {
	url: string;
	width: number;
	height: number;
}

/** A token's inner ref back to a picture, or null when any part is off (then the words just show). */
export function giphyPicture(ref: string): GiphyPicture | null {
	const m = GIPHY_REF_RE.exec(ref);
	if (!m || !goodPath(m[2])) return null;
	const width = Number(m[3]);
	const height = Number(m[4]);
	if (!width || !height) return null;
	return { url: `https://${HOST_CODES[m[1]]}/media/${m[2]}`, width, height };
}

/** Search words as the server keeps them: single spaces, no control characters, cut short. */
export function cleanQuery(raw: unknown): string {
	return (
		(typeof raw === 'string' ? raw : '')
			// eslint-disable-next-line no-control-regex
			.replace(/[\u0000-\u001f\u007f]/g, ' ')
			.replace(/\s+/g, ' ')
			.trim()
			.slice(0, GIPHY_MAX_QUERY)
			.trim()
	);
}

/** One result as the picker gets it: nothing else from Giphy's reply is passed on. */
export interface GifHit {
	id: string;
	/** A small preview (https, Giphy media host). */
	preview: string;
	/** The ref a picked GIF is posted as (`giphyToken(ref)`). */
	ref: string;
	width: number;
	height: number;
	title: string;
}

/** Plain, short words for a picture's alt text. */
function words(v: unknown, max: number): string {
	// eslint-disable-next-line no-control-regex
	const t = (typeof v === 'string' ? v : '')
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

type Rendition = { url?: unknown; webp?: unknown; width?: unknown; height?: unknown };

/** Prefer the WebP file of a rendition (smaller, still animated); fall back to its GIF url. */
function pick(r: Rendition | undefined): { url: string; width: number; height: number } | null {
	if (!r) return null;
	const width = Number(r.width);
	const height = Number(r.height);
	if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return null;
	for (const u of [r.webp, r.url]) if (isGiphyMediaUrl(u)) return { url: u, width, height };
	return null;
}

/**
 * Cut Giphy's reply down to what the picker needs. Fields used (developers.giphy.com, schema):
 * `data[].id`, `title`, `alt_text`, `images.fixed_width_small` and `images.fixed_width`
 * (`url`, `webp`, `width`, `height`, all strings). Anything malformed is dropped.
 */
export function sanitiseHits(reply: unknown): GifHit[] {
	const data = (reply as { data?: unknown } | null)?.data;
	if (!Array.isArray(data)) return [];
	const out: GifHit[] = [];
	for (const item of data.slice(0, 50)) {
		const g = item as {
			id?: unknown;
			title?: unknown;
			alt_text?: unknown;
			images?: Record<string, Rendition>;
		};
		if (!isGiphyId(g?.id)) continue;
		const small = pick(g.images?.fixed_width_small);
		const sized = pick(g.images?.fixed_width);
		if (!small || !sized) continue;
		const stripped = new URL(small.url);
		stripped.search = '';
		stripped.hash = '';
		const sizedUrl = new URL(sized.url);
		sizedUrl.search = '';
		sizedUrl.hash = '';
		const ref = giphyRefOf(sizedUrl.href, sized.width, sized.height);
		if (!ref || !isGiphyMediaUrl(stripped.href)) continue;
		out.push({
			id: g.id,
			preview: stripped.href,
			ref,
			width: Math.round(sized.width),
			height: Math.round(sized.height),
			title: words(g.alt_text, 120) || words(g.title, 120) || 'GIF'
		});
	}
	return out;
}
