// The band choices on the "Try a Sunday" form (worship band rota, step 6). Pure: the form, the
// server and the specs share it. They always show (Nathan, 2026-12-09: never behind `bandRota` again),
// and an enquiry that picked any of them is a band sign-up for the worship leaders' board.

import { serviceName } from './catalog.js';
export const BAND_JOBS = ['vocals', 'keys', 'guitar', 'bass', 'drums', 'band', 'choir'] as const;
export type BandJob = (typeof BAND_JOBS)[number];

/** What the form and the boards call each band choice. */
export const BAND_JOB_WORDS: Record<BandJob, string> = {
	vocals: 'Vocals',
	keys: 'Keys',
	guitar: 'Guitar',
	bass: 'Bass',
	drums: 'Drums',
	band: 'Something else in the band',
	choir: 'The choir'
};

/** One short line under each tile. */
export const BAND_JOB_HINTS: Record<BandJob, string> = {
	vocals: 'Lead or harmony',
	keys: 'Piano or keyboard',
	guitar: 'Acoustic or electric',
	bass: 'Bass guitar',
	drums: 'Kit or cajon',
	band: 'Strings, brass, anything else',
	get choir() {
		return `Sing in the ${serviceName('Traditional')} service`;
	}
};

/** The service the choir sings in (the public Worship page says the same). */
export const CHOIR_SERVICE = 'Traditional';

export const isBandJob = (j: unknown): j is BandJob =>
	typeof j === 'string' && (BAND_JOBS as readonly string[]).includes(j);
