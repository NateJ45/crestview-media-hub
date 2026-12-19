// Browser side of the crew writes on /my/events (the Manage view): each change posts to the page's own action
// (`?/assign`, `?/unassign`, `?/status`, `?/publish`, which re-check the event's team), then says so
// in a toast with Undo. Nothing is saved here; the server writers are the only ones.
import { deserialize } from '$app/forms';
import { invalidateAll } from '$app/navigation';
import { toast } from '#lib/toast.svelte.js';

type Out = Record<string, unknown>;

async function post(
	action: string,
	id: string,
	fields: Record<string, string>,
	extra = ''
): Promise<Out> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	const res = await fetch(`/my/events?/${action}&id=${encodeURIComponent(id)}${extra}`, {
		method: 'POST',
		body,
		headers: { 'x-sveltekit-action': 'true' }
	});
	const out = deserialize(await res.text());
	if (out.type !== 'success') {
		const d = out.type === 'failure' ? (out.data as { message?: string } | undefined) : undefined;
		throw new Error(d?.message ?? 'That did not work. Try again.');
	}
	await invalidateAll();
	return (out.data ?? {}) as Out;
}

async function say(run: () => Promise<void>) {
	try {
		await run();
	} catch (e) {
		toast.show({ message: (e as Error).message, tone: 'error' });
	}
}

/** Put a person (an opaque pick key) on a role; Undo takes them off again. */
export const putIn = (eventId: string, roleId: string, person: string, who: string, role: string) =>
	say(async () => {
		const out = await post('assign', eventId, { role: roleId, person });
		const place = String(out.place ?? '');
		toast.show({
			message: `${who} is on ${role}.`,
			tone: 'ok',
			duration: 10000,
			undo: place ? async () => void (await post('unassign', eventId, { place })) : undefined
		});
	});

/** Take a place off; Undo puts the same person back when their pick key is known. */
export const takeOff = (
	eventId: string,
	roleId: string,
	placeId: string,
	who: string,
	role: string,
	personKey: string | null
) =>
	say(async () => {
		await post('unassign', eventId, { place: placeId });
		toast.show({
			message: `${who} is off ${role}.`,
			tone: 'ok',
			duration: 10000,
			undo: personKey
				? async () => void (await post('assign', eventId, { role: roleId, person: personKey }))
				: undefined
		});
	});

/** Archive or bring back an event; Archive has Undo. */
export const setArchived = (eventId: string, title: string, archive: boolean) =>
	say(async () => {
		await post('status', eventId, {}, `&to=${archive ? 'archived' : 'open'}`);
		toast.show(
			archive
				? {
						message: `${title} archived.`,
						tone: 'ok',
						duration: 10000,
						undo: async () => void (await post('status', eventId, {}, '&to=open'))
					}
				: { message: `${title} is back.`, tone: 'ok' }
		);
	});

/** Show a draft to the team (no Undo: it is shown from now on). */
export const publish = (eventId: string, title: string) =>
	say(async () => {
		await post('publish', eventId, {});
		toast.show({ message: `${title} is now shown to the team.`, tone: 'ok' });
	});
