// Puts a person in one place, or leaves it open ('' ), from the service page's panel: the team's own
// write (`fillNow`, `slot` or `bandSlot`) with whoever the page saw there as `expected`, and a toast
// whose Undo is the same write the other way round, so it refuses if the place has moved on since.
// `reload`: as `postLead` takes it ('after' answers as soon as the write is in).
import { toast } from '#lib/toast.svelte.js';
import type { LeadSeat } from '#lib/service-lead.js';
import { postLead, type LeadResult } from './lead-post.js';

const bandFields = (s: LeadSeat, person: string, expected: string) => ({
	serviceKey: s.band!.serviceKey,
	positionId: s.band!.positionId,
	seat: String(s.band!.seat),
	person,
	expected
});

export async function putInSeat(
	s: LeadSeat,
	person: string,
	said: string,
	path?: string,
	reload: true | 'after' = true
): Promise<LeadResult> {
	const was = s.person;
	const r = s.band
		? await postLead(
				'bandSlot',
				{ ...bandFields(s, person, was), version: String(s.band.version) },
				path,
				reload
			)
		: was === '' && person !== '' && !s.own
			? await postLead('fillNow', { id: s.rowId, slot: s.slot!, person }, path, reload)
			: await postLead(
					'slot',
					{ id: s.rowId, slot: s.slot!, value: person, expected: was },
					path,
					reload
				);
	if (!r.ok) return r;
	toast.show({
		message: said,
		tone: 'ok',
		undo: async () => {
			const u = s.band
				? await postLead('bandSlot', { ...bandFields(s, was, person), undo: '1' }, path)
				: await postLead(
						'slot',
						{ id: s.rowId, slot: s.slot!, value: was, expected: person },
						path
					);
			if (!u.ok) throw new Error(u.message);
		}
	});
	return r;
}
