// Ticks saved on the phone (2026-12-11, docs/DESIGN.md "Saves that show at once"). A form with
// `busyEnhance({ offline: true })` that loses its post for want of signal keeps it here, in
// localStorage, and the hub sends it when the connection comes back (`hooks.client.ts`): in
// order, once each. Only for posts that set a tick or a mark to a value (on or off, done or not),
// so sending one again, or late, can never do harm: never a post that takes, offers, emails,
// uploads or answers for a team. Each parcel carries the opaque mark of the person who made it
// (`x-cv-who`, `viewerMark` in instant.ts) and is sent only while the same person is signed in;
// anyone else's are dropped unsent. Nothing older than a day is sent.

export interface Parcel {
	/** The form's action address, as SvelteKit posts it (`/my/todos?/done`). */
	action: string;
	fields: [string, string][];
	/** Who made it (the opaque `x-cv-who` mark). */
	owner: string;
	at: number;
}

export const OUTBOX_KEY = 'cv-outbox';
export const OUTBOX_MAX = 50;
export const OUTBOX_MAX_MS = 24 * 60 * 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function isParcel(p: unknown): p is Parcel {
	const x = p as Parcel;
	return (
		!!x &&
		typeof x.action === 'string' &&
		typeof x.owner === 'string' &&
		typeof x.at === 'number' &&
		Array.isArray(x.fields) &&
		x.fields.every((f) => Array.isArray(f) && typeof f[0] === 'string' && typeof f[1] === 'string')
	);
}

/** The parcels waiting, newest last, without any older than a day. */
export function loadOutbox(store: Store | undefined, now = Date.now()): Parcel[] {
	try {
		const raw = JSON.parse(store?.getItem(OUTBOX_KEY) ?? '[]');
		return Array.isArray(raw) ? raw.filter(isParcel).filter((p) => now - p.at < OUTBOX_MAX_MS) : [];
	} catch {
		return [];
	}
}

export function saveOutbox(store: Store | undefined, list: Parcel[]): void {
	try {
		if (list.length) store?.setItem(OUTBOX_KEY, JSON.stringify(list));
		else store?.removeItem(OUTBOX_KEY);
	} catch {
		// Storage full or blocked: the parcel is lost, as a failed post always was.
	}
}

/** A form's fields as a parcel's, or null when one is a file (never kept). */
export function fieldsOf(form: FormData): [string, string][] | null {
	const out: [string, string][] = [];
	for (const [k, v] of form.entries()) {
		if (typeof v !== 'string') return null;
		out.push([k, v]);
	}
	return out;
}

/** Add a parcel at the end; the oldest go once there are more than OUTBOX_MAX. */
export function addParcel(list: Parcel[], p: Parcel): Parcel[] {
	return [...list, p].slice(-OUTBOX_MAX);
}

export type SendResult = 'sent' | 'refused' | 'offline';

export interface SendDeps {
	/** Posts one parcel: 'refused' with the hub's words, or 'offline' if it could not reach it. */
	post: (p: Parcel) => Promise<{ result: SendResult; words?: string }>;
	/** The person signed in now (null while not yet known: nothing is sent). */
	viewer: () => string | null;
}

/**
 * Send what is waiting, oldest first, and return what is left plus what happened. Stops at the
 * first parcel that cannot reach the hub (the rest wait, in order); a refused one is dropped and
 * its words returned; another person's parcels are dropped unsent.
 */
export async function sendOutbox(
	list: Parcel[],
	deps: SendDeps
): Promise<{ left: Parcel[]; sent: number; refused: string[] }> {
	const who = deps.viewer();
	if (!who) return { left: list, sent: 0, refused: [] };
	const mine = list.filter((p) => p.owner === who);
	let sent = 0;
	const refused: string[] = [];
	for (let i = 0; i < mine.length; i++) {
		const { result, words } = await deps.post(mine[i]);
		if (result === 'offline') return { left: mine.slice(i), sent, refused };
		if (result === 'sent') sent++;
		else refused.push(words ?? '');
	}
	return { left: [], sent, refused };
}
