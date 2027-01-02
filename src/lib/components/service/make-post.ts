// What the "Add a service" and "Change this service" panels read and post (docs/REFERENCE.md "Making
// services"). Every write goes to `/my/schedule`, wherever the panel is open, so a toast's Undo
// still works after the page has changed.
import type { ActData } from '#lib/service-acts.js';
import type { MakeData } from '#lib/service-make.js';
import { readPart } from '#lib/time-limit.js';
import { toast } from '#lib/toast.svelte.js';
import { postLead, type LeadResult } from './lead-post.js';

const PATH = '/my/schedule';
export const postMake = (name: string, fields: Record<string, string>) =>
	postLead(name, fields, PATH, name !== 'previewChange');

async function read<T>(what: string, date: string): Promise<T | null> {
	try {
		return await readPart<T>(`${PATH}/${what}${date ? `?date=${date}` : ''}`);
	} catch {
		return null;
	}
}
export const readMake = (date = '') => read<MakeData>('make', date);
/** What is in each service of a date, and the services deleted from days to come. */
export const readActs = (date = '') => read<ActData>('acts', date);

/** Says what was saved, with an Undo that says why when it cannot, and a way on when there is one. */
export function saidWithUndo(
	r: LeadResult,
	name: string,
	fields: Record<string, string>,
	link?: { label: string; onclick: () => void }
): void {
	toast.show({
		message: r.message,
		tone: 'ok',
		link,
		undo: async () => {
			const u = await postMake(name, fields);
			if (!u.ok) throw new Error(u.message);
		}
	});
}

/** The place field's choices. */
export const placeOptions = (places: { id: string; name: string }[], usual: string) => [
	{ value: '', label: usual },
	...places.map((p) => ({ value: p.id, label: p.name }))
];

/** The numbers of these jobs, as the actions read them. */
export const countFields = (
	counts: Record<string, number>,
	jobs: readonly string[]
): Record<string, string> =>
	Object.fromEntries(jobs.map((k) => [`need_${k}`, String(counts[k] ?? 0)]));
