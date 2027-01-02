// "I'll do it": a volunteer takes an open place from wherever they see it (My Schedule's "Open to
// take", the day's page, a place they pressed). One post, `/my?/take`, whose guard lets the first
// press win, and a toast whose Undo is `giveBack`.
import { postAction } from '#lib/forms/enhance.js';
import type { OpenJob } from '#lib/server/slot-offers.js';
import { dayDate } from '#lib/team.js';
import { toast } from '#lib/toast.svelte.js';

/** True when they are on it now; a refusal is said in its own words. */
export async function takeJob(j: OpenJob): Promise<boolean> {
	const fields = { id: j.serviceId, slot: j.slot };
	try {
		await postAction('/my?/take', fields);
	} catch (e) {
		toast.show({ message: (e as Error).message, tone: 'error' });
		return false;
	}
	toast.show({
		message: `Thank you! You're on ${j.job} on ${dayDate(j.date)}.`,
		tone: 'ok',
		undo: () => postAction('/my?/giveBack', fields)
	});
	return true;
}
