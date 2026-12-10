// The notification the service worker shows for one push message. Pure. The link is always a
// path on this hub, whatever the message says.

/** A same-origin path, or the inbox. */
export function safePath(url: unknown): string {
	return typeof url === 'string' &&
		url.startsWith('/') &&
		!url.startsWith('//') &&
		!url.includes('\\') &&
		!/[\u0000-\u001f]/.test(url)
		? url
		: '/my/for-you';
}

export interface Note {
	title: string;
	options: {
		body: string;
		tag: string;
		/** Buzz again when a newer one replaces it. */
		renotify: boolean;
		icon: string;
		/** Android's status bar mark: one colour on nothing (the phone tints it). */
		badge: string;
		/** When the hub sent it, so a late delivery shows its real time. */
		timestamp?: number;
		/** Ignored where there are no buttons (iPhone). Each opens the same page as a tap. */
		actions?: { action: string; title: string }[];
		data: { url: string; id: string };
	};
}

export const ICON = '/icons/icon-192.png';
export const BADGE = '/icons/badge-96.png';

/** Every push shows something (browsers require it), even one that cannot be read. */
export function noteFrom(data: unknown): Note {
	const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
	const text = (v: unknown, fallback: string) => (typeof v === 'string' && v ? v : fallback);
	const action = text(d.action, '');
	return {
		title: text(d.title, 'Crestview Media & Worship'),
		options: {
			body: text(d.body, 'Open the hub to see what is new.'),
			tag: text(d.tag, 'hub'),
			renotify: d.silent !== true,
			icon: ICON,
			badge: BADGE,
			...(typeof d.at === 'number' && Number.isFinite(d.at) ? { timestamp: d.at } : {}),
			...(action ? { actions: [{ action: 'open', title: action }] } : {}),
			data: { url: safePath(d.url), id: text(d.id, '') }
		}
	};
}

/** Open windows in the order to try them: one already on the page first, so nothing is reloaded. */
export function windowsFirst<T extends { url: string }>(open: readonly T[], target: string): T[] {
	return [...open].sort((a, b) => Number(b.url === target) - Number(a.url === target));
}
