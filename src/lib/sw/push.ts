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
		data: { url: string; id: string };
	};
}

/** Every push shows something (browsers require it), even one that cannot be read. */
export function noteFrom(data: unknown): Note {
	const d = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
	const text = (v: unknown, fallback: string) => (typeof v === 'string' && v ? v : fallback);
	return {
		title: text(d.title, 'Crestview Media Team'),
		options: {
			body: text(d.body, 'Open the hub to see what is new.'),
			tag: text(d.tag, 'hub'),
			renotify: true,
			icon: '/icons/icon-192.png',
			data: { url: safePath(d.url), id: text(d.id, '') }
		}
	};
}
