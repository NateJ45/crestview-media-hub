// Module 10, Get set up: today's "Get set up" card until every step is done or "Not now", else
// the one line about putting the hub on a phone until it is done or put away. The page decides
// which (`data.setUp`, from `showFirstRun` and the first-run marks, as it does today); while the
// welcome panel leads neither shows. Pure.
import type { ModuleDef } from './types.js';

export const setUp: ModuleDef = {
	id: 'set-up',
	build({ data }) {
		if (data.live || data.welcome || !data.setUp) return null;
		return { kind: 'set-up', card: data.setUp };
	}
};
