// Read the page's data again after a save, without ever holding a button for it: the save is
// already in, so after `RELOAD_LIMIT_MS` the caller carries on and the data lands when it lands.
// Use this, not a bare `await invalidateAll()`, wherever something on screen is busy meanwhile.
import { invalidateAll } from '$app/navigation';
import { RELOAD_LIMIT_MS, SlowError, within } from './time-limit.js';

/** True once the new data is on the page, false when the wait ran out first. */
export async function reloadPage(read: () => Promise<void> = invalidateAll): Promise<boolean> {
	try {
		await within(read(), RELOAD_LIMIT_MS);
		return true;
	} catch (e) {
		if (!(e instanceof SlowError)) throw e;
		return false;
	}
}
