// The page Content Security Policy, ENFORCED since 2026-12-10, report-only from 2026-12-03 (docs/REFERENCE.md "Security headers").
// SvelteKit adds a nonce for its own inline scripts and for the two in src/app.html
// (`nonce="%sveltekit.nonce%"`); vite.config.ts passes this to `sveltekit({ csp })`.
// Kept free of imports so vite.config.ts can load it at build time.

/** The scheme and host of the realtime sidecar's WebSocket (wrangler.jsonc REALTIME_URL). */
export function socketOrigin(realtimeUrl: string | undefined): string | null {
	if (!realtimeUrl) return null;
	try {
		const u = new URL(realtimeUrl);
		if (u.protocol !== 'wss:' && u.protocol !== 'ws:') return null;
		return `${u.protocol}//${u.host}`;
	} catch {
		return null;
	}
}

/** REALTIME_URL from wrangler.jsonc's text (comments allowed), or undefined. */
export function realtimeUrlFrom(wranglerText: string): string | undefined {
	const m = /"REALTIME_URL"\s*:\s*"([^"]*)"/.exec(wranglerText);
	return m?.[1] || undefined;
}

// Cloudflare Web Analytics (beacon on public pages) and Turnstile (/try and sign in).
const ANALYTICS_SCRIPT = 'https://static.cloudflareinsights.com';
const ANALYTICS_CONNECT = 'https://cloudflareinsights.com';
const TURNSTILE = 'https://challenges.cloudflare.com';

type Source = string;

// Svelte's server render writes `onerror="this.__e=event"` (and onload) on an <img> with an
// error or load handler, to replay the event on hydration. 'unsafe-hashes' with this one hash
// allows exactly that fixed attribute and no other inline handler.
export const SVELTE_REPLAY_HASH = 'sha256-7dQwUgLau1NFCCGjfn9FsYptB6ZtWxJin6VohGIu20I=';

/**
 * The enforced directives (violations are still reported to /csp-report). GSAP and three.js are bundled, so 'self' covers them; media,
 * guide pictures and the desk renders are served by the hub. 'unsafe-inline' stays on styles:
 * Svelte transitions and style: directives write inline styles, and SvelteKit leaves a
 * nonce off style-src when 'unsafe-inline' is present, so the two never fight.
 */
export function cspDirectives(realtimeUrl?: string): Record<string, Source[]> {
	const socket = socketOrigin(realtimeUrl);
	return {
		'default-src': ['self'],
		'script-src': ['self', 'unsafe-hashes', SVELTE_REPLAY_HASH, ANALYTICS_SCRIPT, TURNSTILE],
		'style-src': ['self', 'unsafe-inline', 'https://fonts.googleapis.com'],
		'font-src': ['self', 'data:', 'https://fonts.gstatic.com'],
		// YouTube thumbnails in guides and Learn; blob: for upload previews and the 3D model;
		// Subsplash sermon pictures on Watch (only Subsplash hosts are stored: isSubsplashUrl).
		'img-src': [
			'self',
			'data:',
			'blob:',
			'https://i.ytimg.com',
			'https://subsplash.com',
			'https://*.subsplash.com',
			// GIF search in chat: pictures only from the Giphy media hosts (isGiphyMediaUrl, giphy.ts).
			'https://media.giphy.com',
			'https://media0.giphy.com',
			'https://media1.giphy.com',
			'https://media2.giphy.com',
			'https://media3.giphy.com',
			'https://media4.giphy.com'
		],
		'media-src': ['self', 'blob:'],
		// blob: because three.js's GLTF loader fetches the 3D desk's embedded textures that way.
		// Voice rooms in chat (docs/REFERENCE.md "Team chat", "Voice") add no host on purpose: the page's only
		// HTTP calls go to the hub ('self', /my/chat/voice), which alone talks to the Realtime SFU
		// API (rtc.live.cloudflare.com) with the token. The WebRTC media and its STUN check
		// (stun:stun.cloudflare.com:3478) are not fetches, so connect-src does not govern them.
		'connect-src': ['self', 'blob:', ANALYTICS_CONNECT, TURNSTILE, ...(socket ? [socket] : [])],
		// The Watch page player (Subsplash, editable in Hub settings), guide videos and Turnstile.
		'frame-src': [
			'self',
			'https://subsplash.com',
			'https://*.subsplash.com',
			'https://www.youtube-nocookie.com',
			'https://www.youtube.com',
			// Vimeo videos play inline in chat link previews (build A2, playerUrl in chat-preview.ts).
			'https://player.vimeo.com',
			TURNSTILE
		],
		'worker-src': ['self'],
		'manifest-src': ['self'],
		'object-src': ['none'],
		'base-uri': ['self'],
		'form-action': ['self'],
		'frame-ancestors': ['self'],
		// report-uri only: Chrome ignores it whenever report-to is present, and its Reporting API
		// batches never reached /csp-report in testing (2026-12-03); report-uri arrives at once.
		'report-uri': ['/csp-report']
	};
}
