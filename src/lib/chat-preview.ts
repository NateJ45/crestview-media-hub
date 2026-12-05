// Link previews in team chat (build A2, docs/CHAT-NEXT-PLAN.md 1d and 1e, docs/REFERENCE.md "Team chat"): the pure
// rules. The Worker fetches a page once when the message is sent (server/chat-link-fetch.ts), never
// on a page GET; the card is stored by URL and its picture is copied into R2 and served by the hub,
// so `img-src` does not grow. YouTube and Vimeo play inline from their own players (CSP
// `frame-src`). A hub link (`/my/...`) is drawn from the hub's own data, only for places the reader
// can open (`placesFor`), never fetched.
import { safeHref } from '#lib/blocks/inline.js';

export const MAX_PREVIEW_TITLE = 140;
export const MAX_PREVIEW_DESC = 220;
export const MAX_PREVIEW_SITE = 60;

const URL_RE = /https:\/\/[^\s<>"'`]+/i;

/** The first https link in a message's words, trailing punctuation dropped, or null. */
export function firstLink(body: string): string | null {
	// Code spans keep their words exactly and are not previewed.
	const words = body.replace(/`[^`]*`/g, ' ');
	const m = URL_RE.exec(words);
	if (!m) return null;
	const url = m[0].replace(/[.,;:!?)\]]+$/, '');
	return safeHref(url) && isPreviewable(url) ? url : null;
}

/** A host the Worker may fetch: a public name, never an address, never a local or internal name. */
export function isPublicHost(host: string): boolean {
	const h = host.toLowerCase().replace(/\.$/, '');
	if (!h || !h.includes('.')) return false;
	if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[')) return false;
	return !/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|example|invalid)$/.test(h);
}

/** https, a public host, the default port, no user name or password in it. */
export function isPreviewable(raw: string): boolean {
	try {
		const u = new URL(raw);
		return (
			u.protocol === 'https:' && !u.username && !u.password && !u.port && isPublicHost(u.hostname)
		);
	} catch {
		return false;
	}
}

export type VideoSite = 'youtube' | 'vimeo';

/** A YouTube or Vimeo video's id from its link, or null. */
export function videoOf(raw: string): { site: VideoSite; id: string } | null {
	let u: URL;
	try {
		u = new URL(raw);
	} catch {
		return null;
	}
	const host = u.hostname.toLowerCase().replace(/^www\.|^m\./, '');
	const yt = (id: string | null | undefined) =>
		id && /^[A-Za-z0-9_-]{11}$/.test(id) ? { site: 'youtube' as const, id } : null;
	if (host === 'youtu.be') return yt(u.pathname.slice(1).split('/')[0]);
	if (host === 'youtube.com' || host === 'music.youtube.com') {
		if (u.pathname === '/watch') return yt(u.searchParams.get('v'));
		const m = /^\/(shorts|live|embed)\/([^/]+)/.exec(u.pathname);
		return m ? yt(m[2]) : null;
	}
	if (host === 'vimeo.com') {
		const m = /^\/(?:video\/)?(\d{5,12})(?:\/|$)/.exec(u.pathname);
		return m ? { site: 'vimeo', id: m[1] } : null;
	}
	if (host === 'player.vimeo.com') {
		const m = /^\/video\/(\d{5,12})/.exec(u.pathname);
		return m ? { site: 'vimeo', id: m[1] } : null;
	}
	return null;
}

/** The player address for a video (YouTube's no-cookie host; both are in the CSP `frame-src`). */
export function playerUrl(v: { site: VideoSite; id: string }): string {
	return v.site === 'youtube'
		? `https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&rel=0`
		: `https://player.vimeo.com/video/${v.id}?autoplay=1&dnt=1`;
}

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	'#39': "'",
	nbsp: ' '
};

/** Plain words from an attribute or title: entities decoded, tags and spare spaces gone. */
export function plainText(raw: string, max: number): string {
	const s = raw
		.replace(/<[^>]*>/g, ' ')
		.replace(/&(#\d{1,6}|#x[0-9a-f]{1,6}|[a-z]{2,6}|#39);/gi, (m, e: string) => {
			const k = e.toLowerCase();
			if (ENTITIES[k]) return ENTITIES[k];
			const n = k.startsWith('#x')
				? parseInt(k.slice(2), 16)
				: k.startsWith('#')
					? Number(k.slice(1))
					: NaN;
			return Number.isFinite(n) && n > 31 && n < 0x110000 ? String.fromCodePoint(n) : m;
		})
		// eslint-disable-next-line no-control-regex
		.replace(/[\u0000-\u001f\u007f]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();
	return [...s].length > max
		? `${[...s]
				.slice(0, max - 1)
				.join('')
				.trimEnd()}…`
		: s;
}

export interface PageMeta {
	title: string;
	description: string;
	site: string;
	/** An absolute https picture address, or ''. */
	image: string;
}

/** Open Graph and plain <title>/<meta> facts from the start of a page. Never runs anything. */
export function readMeta(html: string, pageUrl: string): PageMeta {
	const head = html.slice(0, 200_000);
	const metas = new Map<string, string>();
	for (const m of head.matchAll(/<meta\b[^>]*>/gi)) {
		const tag = m[0];
		const key = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1]?.toLowerCase();
		const content = /\bcontent\s*=\s*"([^"]*)"|\bcontent\s*=\s*'([^']*)'/i.exec(tag);
		if (key && content && !metas.has(key)) metas.set(key, content[1] ?? content[2] ?? '');
	}
	const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? '';
	const pick = (...keys: string[]) =>
		keys.map((k) => metas.get(k)).find((v) => v && v.trim()) ?? '';
	let host = '';
	try {
		host = new URL(pageUrl).hostname.replace(/^www\./, '');
	} catch {
		// Leave it empty.
	}
	let image = pick('og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src');
	try {
		image = image ? new URL(plainText(image, 2000), pageUrl).toString() : '';
	} catch {
		image = '';
	}
	if (!image.startsWith('https://') || !isPreviewable(image)) image = '';
	return {
		title: plainText(pick('og:title', 'twitter:title') || titleTag, MAX_PREVIEW_TITLE),
		description: plainText(
			pick('og:description', 'twitter:description', 'description'),
			MAX_PREVIEW_DESC
		),
		site: plainText(pick('og:site_name') || host, MAX_PREVIEW_SITE),
		image
	};
}

/** A preview as a screen gets it. */
export type PreviewView =
	| {
			kind: 'web';
			url: string;
			site: string;
			title: string;
			description: string;
			/** The hub's own copy of the page's picture, or null. */
			thumb: string | null;
			/** A YouTube or Vimeo player for the inline play button. */
			video: { site: VideoSite; id: string } | null;
			/** The writer may take the preview off their message. */
			mayRemove: boolean;
	  }
	| { kind: 'hub'; path: string; title: string; mayRemove: boolean };

export const isPreviewId = (v: unknown): v is string =>
	typeof v === 'string' && /^lp_[a-f0-9]{16}$/.test(v);
export const previewThumbUrl = (id: string) => `/my/chat/previews/${id}`;
