// Browser side of Band people's writes: each change posts to the page's own guarded action
// (`?/bandSkill`, `?/bandPrefs`, `?/bandAdd`, `?/bandRemove`, which call the existing `band-rota.ts` writers), then says so in a toast with Undo. Nothing is
// saved here; the server writers are the only ones, and a stale answer changes nothing.
import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import { toast } from '#lib/toast.svelte.js';

type Out = Record<string, unknown>;

// The Band view of People (it was /admin/worship/band/people); its actions are `band...` there.
export const BAND_PEOPLE = '/my/team/people';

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

/** What someone plays and how well; Undo puts the old level back. */
export const setLevel = (
	rota: string,
	words: (level: string) => string,
	positionId: string,
	was: string,
	to: string
) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'bandSkill', { rota, positionId, level: to, expected: was });
		ok(
			words(to),
			async () =>
				void (await bandPost(BAND_PEOPLE, 'bandSkill', {
					rota,
					positionId,
					level: was,
					expected: to
				}))
		);
	});

export type Prefs = { maxPerMonth: string; services: string; note: string };

/** Most a month, services and the note; Undo puts the earlier answers back. */
export const setPrefs = (rota: string, before: Prefs, after: Prefs, words: string) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'bandPrefs', { rota, ...after });
		ok(words, async () => void (await bandPost(BAND_PEOPLE, 'bandPrefs', { rota, ...before })));
	});

/** Take someone off the band (archived, never deleted); Undo adds them back with it all. */
export const takeOffBand = (rota: string, who: string) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'bandRemove', { rota });
		ok(
			`${who} is off the band.`,
			async () => void (await bandPost(BAND_PEOPLE, 'bandAdd', { rota }))
		);
	});

/** Put someone on the band; Undo takes them off. */
export const putOnBand = (key: string, who: string) =>
	say(async () => {
		await bandPost(BAND_PEOPLE, 'bandAdd', { rota: key });
		ok(
			`${who} is on the band. Say what they play in their row.`,
			async () => void (await bandPost(BAND_PEOPLE, 'bandRemove', { rota: key }))
		);
	});
