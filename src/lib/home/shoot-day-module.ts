// The shoot-day home module (docs/SHOOT-DAY-PLAN.md part 6): the lead card for someone holding a
// spot on a shoot today (or tomorrow after 5pm). It stands down when Sunday mode carries the
// shoot on the person's station (`carriedBySunday`), so there is never a second lead; a live run
// hides it like every module outside `LIVE_MODULES`. Pure.
import { carriedBySunday } from './shoot-day.js';
import type { ModuleDef } from './types.js';

export const shootDay: ModuleDef = {
	id: 'shoot-day',
	build(input) {
		const day = input.shootDay;
		if (!day) return null;
		if (carriedBySunday(input.sunday, input.phase)) return null;
		return { kind: 'shoot-day', day };
	}
};
