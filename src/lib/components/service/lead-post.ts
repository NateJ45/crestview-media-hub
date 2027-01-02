// Post one of the leader actions from code and say how it went (docs/SERVICE-PAGE-PLAN.md section
// 5). The page's own load reruns on success so the rows show what the hub now holds: waited for, or
// (`'after'`, a panel that closes on the save) started and left to land behind the closed panel. A
// refusal comes back in the server's words and changes nothing on the page. Nothing here writes
// anything itself.
import { deserialize, type ActionResult } from '$app/forms';
import { goto } from '$app/navigation';
import { lostWords } from '#lib/forms/enhance.js';
import { reloadPage } from '#lib/reload.js';
import { servicePanel } from './service-panel.svelte.js';

export interface LeadResult {
	ok: boolean;
	/** What a refusal answered with: 409 is a change that somebody else got in first. */
	status?: number;
	message: string;
	data: Record<string, unknown>;
}

/** What was done, then whether the people it is about hear of it (the server's sentence, told.ts). */
export const saidAndTold = (said: string, r: LeadResult): string =>
	typeof r.data.told === 'string' && r.data.told ? `${said} ${r.data.told}` : said;

export async function postLead(
	name: string,
	fields: Record<string, string>,
	/** The service page's address (Many weeks posts to a date's page from the rota); default: this page. */
	path: string = location.pathname,
	/** A question that changes nothing (`false`) leaves the page as it is. */
	reload: boolean | 'after' = true
): Promise<LeadResult> {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) body.set(k, v);
	let result: ActionResult;
	try {
		const res = await fetch(`${path}?/${name}`, {
			method: 'POST',
			body,
			headers: { accept: 'application/json', 'x-sveltekit-action': 'true' }
		});
		result = deserialize(await res.text());
	} catch (e) {
		return { ok: false, message: lostWords(e), data: {} };
	}
	if (result.type === 'redirect') {
		await goto(result.location);
		return { ok: true, message: '', data: {} };
	}
	const data = (result.type === 'success' || result.type === 'failure' ? result.data : null) ?? {};
	const words = typeof data.message === 'string' ? data.message : '';
	if (result.type === 'success') {
		if (reload === 'after') void reloadPage().then(() => servicePanel.settle());
		else if (reload) await reloadPage();
		return { ok: true, message: words, data };
	}
	return {
		ok: false,
		status: result.status,
		message: words || 'That did not go through. Please try again.',
		data
	};
}
