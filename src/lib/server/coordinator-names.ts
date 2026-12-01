// The coordinators' first names for public copy: Setup C10 in the D1 mirror of the Sheet,
// split the same way sign-in does. Never throws (the root layout awaits it on every page):
// an empty cell or any error falls back to the fixture names in content/involved.ts.
import { splitCoordinators } from '#lib/coordinators.js';
import { coordinators as fallback } from '#lib/content/involved.js';
import { getMeta } from './db.js';

export async function getCoordinatorNames(db: D1Database): Promise<string[]> {
	try {
		const names = splitCoordinators((await getMeta(db))?.setup?.coordinators);
		return names.length ? names : [...fallback];
	} catch {
		return [...fallback];
	}
}
