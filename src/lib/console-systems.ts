// The coordinators' "systems" strip on Today (docs/DESIGN.md "Console feel"): three lamps made
// from numbers the page already loads. Pure, tested in console-systems.spec.ts.

export type SystemTone = 'ok' | 'warn' | 'quiet';

export interface SystemLamp {
	key: 'sync' | 'cover' | 'confirm';
	label: string;
	tone: SystemTone;
	/** The number beside the lamp ("4/6", "Up to date"), drawn as a readout. */
	readout: string;
	/** One line under it. */
	words: string;
	/** A segmented gauge for the counts that have one. */
	gauge: { value: number; max: number } | null;
	href: string | null;
}

/**
 * Three lamps: the rota copy (sync), the next Sunday's coverage and who has said "I'll be there".
 * Amber means "worth a look", never red; "Not yet" confirmations are neutral. Every lamp has its
 * words, so none relies on colour.
 */
export function systemLamps(input: {
	sync: 'ok' | 'offline' | 'empty';
	syncedWords: string;
	next: { date: string; needed: number; filled: number; open: number } | null;
	day: string;
	confirm: { confirmed: number; notYet: number; cant: number } | null;
}): SystemLamp[] {
	const out: SystemLamp[] = [];
	out.push({
		key: 'sync',
		label: 'Rota sync',
		tone: input.sync === 'ok' ? 'ok' : 'warn',
		readout: input.sync === 'ok' ? 'Up to date' : input.sync === 'offline' ? 'Offline' : 'No copy',
		words:
			input.sync === 'ok'
				? input.syncedWords || 'Following the Sheet live'
				: input.sync === 'offline'
					? 'Not following the Sheet live right now'
					: 'The hub has no copy of the Sheet yet',
		gauge: null,
		href: null
	});
	const n = input.next;
	out.push({
		key: 'cover',
		label: n ? `Coverage, ${input.day}` : 'Coverage',
		tone: !n ? 'quiet' : n.open > 0 ? 'warn' : 'ok',
		readout: n ? `${n.filled}/${n.needed}` : 'None',
		words: !n ? 'No service day coming up' : n.open > 0 ? `${n.open} open` : 'Every job filled',
		gauge: n && n.needed > 0 ? { value: n.filled, max: n.needed } : null,
		href: n ? `/admin/schedule#week-${n.date}` : null
	});
	const c = input.confirm;
	const total = c ? c.confirmed + c.notYet : 0;
	out.push({
		key: 'confirm',
		label: 'Confirmations',
		tone: !c || total === 0 ? 'quiet' : c.cant > 0 ? 'warn' : c.notYet === 0 ? 'ok' : 'quiet',
		readout: c && total > 0 ? `${c.confirmed}/${total}` : 'None',
		words:
			!c || total === 0
				? 'Nobody has a job that day yet'
				: [
						c.notYet ? `${c.notYet} not yet` : 'Everyone has answered',
						c.cant ? `${c.cant} can't make it` : ''
					]
						.filter(Boolean)
						.join(', '),
		gauge: c && total > 0 ? { value: c.confirmed, max: total } : null,
		href: '#conf'
	});
	return out;
}
