// Browser side of the band desk's writes (Schedule and People): each change posts to the page's
// own guarded action (`?/slot`, `?/needed`, `?/details`, `?/skill`, `?/prefs`, `?/add`, `?/remove`,
// which call the existing `band-rota.ts` writers), then says so in a toast with Undo. Nothing is
// saved here; the server writers are the only ones, and a stale answer changes nothing.
import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import { toast } from '#lib/toast.svelte.js';

type Out = Record<string, unknown>;

export const BAND_DESK = '/admin/worship/band';
export const BAND_PEOPLE = '/admin/worship/band/people';

/** Post one action of a band desk page. A refusal throws its words after refreshing the page. */
export async function bandPost(base: string, action: string, fields: Record<string, string>) {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	const res = await fetch(`${base}?/${action}`, {
		method: 'POST',
		body,
		headers: { 'x-sveltekit-action': 'true' }
	});
	const out = deserialize(await res.text());
	await invalidateAll();
	if (out.type !== 'success') {
		const d = out.type === 'failure' ? (out.data as { message?: string } | undefined) : undefined;
		throw new Error(d?.message ?? 'That did not work. Try again.');
	}
	return (out.data ?? {}) as Out;
}

export async function say(run: () => Promise<void>) {
	try {
		await run();
	} catch (e) {
		toast.show({ message: (e as Error).message, tone: 'error' });
	}
}

export const ok = (message: string, undo?: () => Promise<void>) =>
	toast.show({ message, tone: 'ok', duration: 10000, undo });

// ---------- Schedule ----------

export type SeatChange = {
	serviceKey: string;
	positionId: string;
	seat: number;
	/** Who holds it now ('' for open). */
	was: string;
	/** Who should hold it ('' leaves it open). */
	person: string;
	version: string;
	/** Words for the toast: "Sam is on Keys." */
	words: string;
};

/** Put someone on a seat, or leave it open. Undo is the same write the other way, guarded too. */
export const setSeat = (c: SeatChange) =>
	say(async () => {
		const out = await bandPost(BAND_DESK, 'slot', {
			serviceKey: c.serviceKey,
			positionId: c.positionId,
			seat: String(c.seat),
			person: c.person,
			expected: c.was,
			version: c.version
		});
		const u = out.undo as {
			serviceKey: string;
			positionId: string;
			seat: number;
			person: string;
			expected: string;
		} | null;
		ok(
			c.words,
			u
				? async () => {
						await bandPost(BAND_DESK, 'slot', {
							serviceKey: u.serviceKey,
							positionId: u.positionId,
							seat: String(u.seat),
							person: u.person,
							expected: u.expected,
							undo: 'yes'
						});
					}
				: undefined
		);
	});

/** Whether the band is needed for a service. `version` reads the current one when Undo runs. */
export const setNeeded = (key: string, on: boolean, version: () => number, words: string) =>
	say(async () => {
		await bandPost(BAND_DESK, 'needed', {
			serviceKey: key,
			version: String(version()),
			needed: on ? 'yes' : 'no'
		});
		ok(
			words,
			async () =>
				void (await bandPost(BAND_DESK, 'needed', {
					serviceKey: key,
					version: String(version()),
					needed: on ? 'no' : 'yes'
				}))
		);
	});

/** A service's call time, rehearsal words and notes (the sheet's one Save). */
export const saveDetails = (fields: Record<string, string>) =>
	say(async () => {
		await bandPost(BAND_DESK, 'details', fields);
		toast.show({ message: 'Saved.', tone: 'ok' });
	});

// ---------- People ----------

/** What someone plays and how well; Undo puts the old level back. */
export const setLevel = (
	rota: string,
	words: (level: string) => string,
	positionId: string,
	was: string,
	to: string
) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'skill', { rota, positionId, level: to, expected: was });
		ok(
			words(to),
			async () =>
				void (await bandPost(BAND_PEOPLE, 'skill', { rota, positionId, level: was, expected: to }))
		);
	});

export type Prefs = { maxPerMonth: string; services: string; note: string };

/** Most a month, services and the note; Undo puts the earlier answers back. */
export const setPrefs = (rota: string, before: Prefs, after: Prefs, words: string) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'prefs', { rota, ...after });
		ok(words, async () => void (await bandPost(BAND_PEOPLE, 'prefs', { rota, ...before })));
	});

/** Take someone off the band (archived, never deleted); Undo adds them back with it all. */
export const takeOffBand = (rota: string, who: string) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'remove', { rota });
		ok(`${who} is off the band.`, async () => void (await bandPost(BAND_PEOPLE, 'add', { rota })));
	});

/** Put someone on the band; Undo takes them off. */
export const putOnBand = (key: string, who: string) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'add', { rota: key });
		ok(
			`${who} is on the band. Say what they play in their row.`,
			async () => void (await bandPost(BAND_PEOPLE, 'remove', { rota: key }))
		);
	});
