// What the "Add a service" and "Change this service" panels read and post (docs/REFERENCE.md "Making
// services"). Every write goes to `/my/schedule`, wherever the panel is open, so a toast's Undo
// still works after the page has changed.
import type { MakeData } from '#lib/service-make.js';
import { toast } from '#lib/toast.svelte.js';
import { postLead, type LeadResult } from './lead-post.js';

const PATH = '/my/schedule';
export const postMake = (name: string, fields: Record<string, string>) =>
	postLead(name, fields, PATH, name !== 'previewChange');

export async function readMake(date = ''): Promise<MakeData | null> {
	try {
		const res = await fetch(`${PATH}/make${date ? `?date=${date}` : ''}`);
		return res.ok ? ((await res.json()) as MakeData) : null;
	} catch {
		return null;
	}
}

/** Says what was saved, with an Undo that says why when it cannot. */
export function saidWithUndo(r: LeadResult, name: string, fields: Record<string, string>): void {
	toast.show({
		message: r.message,
		tone: 'ok',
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
