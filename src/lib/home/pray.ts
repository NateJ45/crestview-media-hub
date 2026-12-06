// Module, Pray now: the office the church clock is in (its scene, colour and the season word, one
// tap into it) and today's reading as one quiet line (src/lib/faith/pray-now.ts). Only for someone
// who turned the Daily Office on and only while its texts are on file: faith off draws nothing,
// never a nudge. No streak, no count, no "not yet". Folded away during a live run (not in
// LIVE_MODULES) and on a duty morning (HIDDEN_ON_DAY). Pure.
import { churchHour } from '#lib/faith/select.js';
import { prayNowView } from '#lib/faith/pray-now.js';
import type { ModuleDef } from './types.js';

export const pray: ModuleDef = {
	id: 'pray',
	build({ data, now }) {
		if (data.live) return null;
		const view = prayNowView(data.faith, churchHour(now));
		return view ? { kind: 'pray', pray: view } : null;
	}
};
