// Module, Today's faith: the day's reading, the week's catechism question and the crew prayer, all
// from public-domain texts picked by the date (src/lib/faith). Nobody writes it and no model is
// involved. Drawn only when there is something to say, folded away while a service is on (the
// live modules list leaves it out), never a streak, a count of days read or a "you missed". Pure.
import { churchHour } from '#lib/faith/select.js';
import { faithHasContent } from '#lib/faith/view.js';
import type { ModuleDef } from './types.js';

export const faith: ModuleDef = {
	id: 'faith',
	build({ data, now }) {
		if (data.live || !faithHasContent(data.faith)) return null;
		return { kind: 'faith', faith: data.faith, hour: churchHour(now) };
	}
};
