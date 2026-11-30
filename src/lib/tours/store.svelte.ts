// The screen's tour state: what is running, what was just recorded and when the last prompt
// showed. The truth is D1 (page.data.tours); `local` covers the moment until the next load.
// Only ever changed in the browser: this module is shared by every request on the server.
import { tourById, tourKey, tipKey, tipById } from './registry.js';
import { mergeSeen, withMark, type SeenMap } from './rules.js';
import type { Outcome, Tour, TourState } from './types.js';

export interface Running {
	tour: Tour;
	/** Started by the hub, not asked for: it stops if a service starts being called. */
	auto: boolean;
}

class TourStore {
	local = $state<SeenMap>({});
	/** The off switch as just set here (null: whatever the server says). */
	off = $state<boolean | null>(null);
	running = $state<Running | null>(null);
	helpOpen = $state(false);
	/** The last prompt (a card, a tip or an automatic tour): where and when. */
	last = $state({ path: '', at: 0 });

	/** The server's state with what this screen has done since. */
	view(server: TourState): TourState {
		return {
			off: this.off ?? server.off,
			live: server.live,
			seen: mergeSeen(server.seen, this.local)
		};
	}

	prompted(path: string) {
		this.last = { path, at: Date.now() };
	}

	async mark(item: string, version: number, outcome: Outcome) {
		this.local = withMark(this.local, item, version, outcome);
		await post({ item, version, outcome });
	}

	async setOff(off: boolean) {
		this.off = off;
		if (off) this.running = null;
		await post({ off });
	}

	/** Start a tour now. `auto` marks it as shown straight away, so it only ever starts once. */
	start(id: string, { auto = false }: { auto?: boolean } = {}) {
		const tour = tourById(id);
		if (!tour) return;
		this.helpOpen = false;
		this.running = { tour, auto };
		void this.mark(tourKey(tour.id), tour.version, 'shown');
	}

	/** "Not now" on the card. */
	notNow(id: string) {
		const tour = tourById(id);
		if (tour) void this.mark(tourKey(tour.id), tour.version, 'dismissed');
	}

	async end(outcome: 'finished' | 'skipped') {
		const run = this.running;
		if (!run) return;
		this.running = null;
		this.prompted(location.pathname);
		await this.mark(tourKey(run.tour.id), run.tour.version, outcome);
	}

	/** Leave a running tour without recording more (the page changed under it). */
	drop() {
		this.running = null;
	}

	tip(id: string, outcome: 'shown' | 'dismissed') {
		const t = tipById(id);
		if (t) void this.mark(tipKey(t.id), t.version, outcome);
	}
}

async function post(body: Record<string, unknown>) {
	try {
		await fetch('/tours/mark', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(body),
			keepalive: true
		});
	} catch {
		// Offline: it may be offered once more later, which is harmless.
	}
}

export const tourStore = new TourStore();
