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

/** Pin a room to the top of your own rail, or hide a direct message until it speaks. */
export async function saveRoomPlace(
	room: string,
	change: { pin?: boolean; hide?: boolean }
): Promise<boolean> {
	return !!(await post({ op: 'place', room, ...change }))?.ok;
}

/** Mark one room read or unread from the rail. */
export async function markRoom(room: string, read: boolean): Promise<boolean> {
	return !!(await post({ op: 'mark', room, read }))?.ok;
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

// ---------- build B: status, saved messages, muting a person, mark all read, announcements ----------

/** What the server said when it refused, in plain words, else null. */
async function refusal(res: Response | null): Promise<string | null> {
	if (res?.ok) return null;
	const j = (await res?.json().catch(() => null)) as { message?: string } | null;
	return j?.message ?? 'That did not work. Try again in a moment.';
}

/** The person's own status words ('' clears it). Null when saved, else the reason. */
export async function saveStatus(
	status: string,
	extra: { emoji?: string; clear?: string } = {}
): Promise<string | null> {
	return refusal(await post({ op: 'status', status, ...extra }));
}

/** Pause notifications ('30m', '1h', '2h', 'tomorrow') or end the pause ('off'). */
export async function savePause(length: string): Promise<boolean> {
	return !!(await post({ op: 'pause', for: length }))?.ok;
}

/** Tick one mention or reply as read on the Mentions page, or all of them. */
export async function saveMentionRead(id: number | 'all'): Promise<boolean> {
	return !!(await post({ op: 'mentionread', id }))?.ok;
}

/** Do not disturb on or off. */
export async function saveDnd(on: boolean): Promise<boolean> {
	return !!(await post({ op: 'dnd', on }))?.ok;
}

/** Save or take back a message on the person's own list. Null when done, else the reason. */
export async function saveMessageMark(id: number, on: boolean): Promise<string | null> {
	return refusal(await post({ op: on ? 'save' : 'unsave', id }));
}

/** Mute or unmute one person for the person themselves (an opaque id). */
export async function mutePerson(pid: string, on: boolean): Promise<boolean> {
	return !!(await post({ op: 'mute', pid, on }))?.ok;
}

/** Mark every room and direct message read. */
export async function readAll(): Promise<boolean> {
	return !!(await post({ op: 'readall' }))?.ok;
}

/** A leader marks a message as an announcement. Null when done, else the reason. */
export async function announce(id: number): Promise<string | null> {
	return refusal(await post({ op: 'announce', id }));
}

export interface ChatToastItem {
	id: number;
	room: string;
	href: string;
	who: string;
	words: string;
	place: string;
	at: string;
}

/** What landed after message id `after` (the toast poll). Null on any failure. */
export async function toastsAfter(
	after: number
): Promise<{ toasts: ChatToastItem[]; newest: number; sounds: boolean } | null> {
	try {
		const res = await fetch(`${ME}?toasts=${after}`, { headers: { accept: 'application/json' } });
		return res.ok
			? ((await res.json()) as { toasts: ChatToastItem[]; newest: number; sounds: boolean })
			: null;
	} catch {
		return null;
	}
}

export interface SavedRow {
	id: number;
	room: string;
	roomLabel: string;
	who: string;
	words: string;
	at: string;
	savedAt: string;
	href: string;
}

export async function loadSaved(): Promise<SavedRow[]> {
	try {
		const res = await fetch(`${ME}?saved=1`, { headers: { accept: 'application/json' } });
		return res.ok ? ((await res.json()) as { saved: SavedRow[] }).saved : [];
	} catch {
		return [];
	}
}
