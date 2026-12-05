// The browser side of /my/chat/me (build A1): the person's own chat choices, a room's notification
// level or mute, drafts and favourite GIFs. Every call is checked again on the server; the person
// is always the signed-in one. Nothing here touches localStorage.
import type { ChatPrefs } from './chat-prefs.js';

const ME = '/my/chat/me';

async function post(body: Record<string, unknown>): Promise<Response | null> {
	try {
		return await fetch(ME, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body)
		});
	} catch {
		return null;
	}
}

/** Save a change to the person's choices; the saved whole comes back, or null. */
export async function savePrefs(change: Partial<ChatPrefs>): Promise<ChatPrefs | null> {
	const res = await post({ op: 'prefs', prefs: change });
	if (!res?.ok) return null;
	return ((await res.json().catch(() => null)) as { prefs?: ChatPrefs } | null)?.prefs ?? null;
}

export async function saveRoomPref(
	room: string,
	change: { level?: string | null; mute?: string }
): Promise<boolean> {
	return !!(await post({ op: 'room', room, ...change }))?.ok;
}

export async function saveDraft(room: string, body: string): Promise<boolean> {
	return !!(await post({ op: 'draft', room, body }))?.ok;
}

export async function setFav(ref: string, on: boolean): Promise<boolean> {
	return !!(await post({ op: 'fav', ref, on }))?.ok;
}

export interface PlusPicture {
	id: string;
	url: string;
	width: number;
	height: number;
	alt: string;
}

/** Recent pictures for the + sheet: the person's own chat uploads and public-ready library pictures. */
export async function recentPictures(): Promise<{ mine: PlusPicture[]; library: PlusPicture[] }> {
	try {
		const res = await fetch(ME, { headers: { accept: 'application/json' } });
		if (!res.ok) return { mine: [], library: [] };
		return (await res.json()) as { mine: PlusPicture[]; library: PlusPicture[] };
	} catch {
		return { mine: [], library: [] };
	}
}
