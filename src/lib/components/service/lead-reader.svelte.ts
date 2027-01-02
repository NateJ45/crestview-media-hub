// One date's leader part (who could take each place), read from `/my/schedule/<date>/lead` when a
// panel opens on a page that is not that date's own: Many weeks, the Services list, Home's "Needs
// you". The newest read wins. A date read again after a save keeps what is on screen until the new
// answer lands; `LeadWait.svelte` is what shows until the first one does.
import type { LeadPart, LeadSeat } from '#lib/service-lead.js';
import { servicePath } from '#lib/service-page.js';

export class LeadReader {
	part = $state.raw<LeadPart | null>(null);
	phase = $state<'loading' | 'ready' | 'failed'>('loading');
	/** The date asked for last ('' before the first). */
	date = $state('');
	private turn = 0;
	/** What is held is still what the page says: nothing was saved since it was read. */
	private fresh = false;

	/** Opens a date. One already held, with nothing saved since, is on screen at once. */
	open(date: string) {
		if (!this.fresh || date !== this.date) {
			this.part = null;
			this.phase = 'loading';
		}
		this.date = date;
		return this.read();
	}
	/** Reads the date on screen again, leaving what is there until the answer lands. */
	async read() {
		const mine = ++this.turn;
		try {
			const r = await fetch(`${servicePath(this.date)}/lead`);
			if (!r.ok || !r.headers.get('content-type')?.includes('json')) throw new Error('not read');
			const part: LeadPart | null = await r.json();
			if (mine !== this.turn) return;
			this.part = part;
			this.phase = 'ready';
			this.fresh = true;
		} catch {
			if (mine === this.turn && this.phase === 'loading') this.phase = 'failed';
		}
	}
	retry() {
		this.phase = 'loading';
		return this.read();
	}
	/** The page's own data changed: the next opening reads before it shows anything. */
	stale() {
		this.fresh = false;
	}
	/** The panel is closing: an answer still on its way must not redraw it while it slides out. */
	drop() {
		this.turn++;
		this.fresh = false;
	}
	seat(rowId: string, key: string): LeadSeat | null {
		return this.part?.seats[`${rowId}|${key}`] ?? null;
	}
}
