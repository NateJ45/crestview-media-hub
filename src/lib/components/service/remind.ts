// Reminds people of one team who have not answered, from the service page's panel: the page's own
// `?/nudge`, and a message whose Undo takes the same press back. Nobody's phone hears before the Undo
// is over (`queuePushAfterUndo`).
import { remindedWords } from '#lib/service-lead.js';
import { toast } from '#lib/toast.svelte.js';
import { postLead, type LeadResult } from './lead-post.js';

export async function remind(
	at: { rowId: string; team: string },
	people: readonly { name: string; label: string }[],
	/** The service page the write goes to, from another page. */
	path: string = location.pathname
): Promise<LeadResult> {
	const place = { id: at.rowId, team: at.team };
	const names = JSON.stringify(people.map((p) => p.name));
	const r = await postLead('nudge', { ...place, people: names }, path, 'after');
	if (!r.ok) return r;
	const n = Number(r.data.asked) || 0;
	toast.show({
		message: remindedWords(n, people.length === 1 ? people[0].label : ''),
		tone: 'ok',
		undo: n
			? async () => {
					const u = await postLead('nudge', { ...place, undo: String(r.data.at) }, path);
					if (!u.ok) throw new Error(u.message);
				}
			: undefined
	});
	return r;
}
