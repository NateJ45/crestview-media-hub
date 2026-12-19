// What a live run is called, and whose seats it has (docs/FEATURE-RULES.md "Live Sunday mode"). Small
// on purpose: the frame's service clock uses it on every page.
import { SPECIAL_SERVICE, serviceName } from './catalog.js';

interface Named {
	service: string;
	/** A special service's own name; '' or absent = the service's. */
	name?: string;
}

/**
 * What a run is called on a screen: a special service's own name ("Christmas Eve, 5:00 pm"), never
 * Contemporary or Traditional, else the service's.
 */
export const runName = (r: Named): string =>
	r.name || (r.service === SPECIAL_SERVICE ? 'Special service' : serviceName(r.service));

/** The same inside a sentence: "the Traditional service", "Christmas Eve, 5:00 pm". */
export const runWords = (r: Named): string =>
	r.name || (r.service === SPECIAL_SERVICE ? 'the special service' : `the ${runName(r)} service`);

/** Is a seat of this service on the run? A special service's run has every seat on its row. */
export const onRun = (runService: string, seatService: string): boolean =>
	runService === SPECIAL_SERVICE || runService === seatService;
