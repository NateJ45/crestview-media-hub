// Edit state for the coordinator grids (Schedule, Training). One instance per page.
//
// A cell shows, in order: the coordinator's own pick (draft), the value it had when
// they started editing (frozen), then the live server value. So a live update from
// another screen never wipes a cell someone is editing; the Sheet's `expected` check
// catches the clash instead, and the refusal keeps their choice visible.
import type { SubmitFunction } from '$app/forms';

export interface CellProblem {
	message: string;
	current?: string;
}

/** How long a saved value is shown before the rota copy must have caught up. */
const KEEP_MS = 120_000;

export class CellEdits {
	drafts = $state<Record<string, string>>({});
	frozen = $state<Record<string, string>>({});
	pending = $state<Record<string, boolean>>({});
	problems = $state<Record<string, CellProblem>>({});
	saved = $state<Record<string, boolean>>({});
	/** Saved values the rota copy has not caught up with yet: shown while it still says `base`. */
	kept = $state<Record<string, { value: string; base: string; until: number }>>({});

	value(key: string, server: string, now = Date.now()): string {
		const k = this.kept[key];
		const catchingUp = k !== undefined && server === k.base && now < k.until;
		return this.drafts[key] ?? this.frozen[key] ?? (catchingUp ? k.value : server);
	}

	/** The Sheet has `value` where the copy here still says `base`: show it until the copy catches up. */
	keep(key: string, value: string, base: string) {
		this.kept[key] = { value, base, until: Date.now() + KEEP_MS };
	}

	/** What the coordinator saw before changing it: sent as `expected`. */
	expected(key: string, server: string): string {
		return this.frozen[key] ?? server;
	}

	/** Cells with a pick that is not saved yet (different from what was there). */
	get unsaved(): number {
		return Object.keys(this.drafts).filter((k) => this.drafts[k] !== this.frozen[k]).length;
	}

	editing(key: string): boolean {
		return key in this.frozen || key in this.drafts;
	}

	focus(key: string, server: string) {
		if (!(key in this.frozen)) this.frozen[key] = this.value(key, server);
	}

	blur(key: string) {
		if (!this.pending[key] && !(key in this.drafts) && !(key in this.problems)) {
			delete this.frozen[key];
		}
	}

	choose(key: string, value: string) {
		this.drafts[key] = value;
		delete this.saved[key];
		delete this.kept[key];
	}

	/** Drop the coordinator's pick and show what the Sheet has now. */
	useTheirs(key: string) {
		delete this.drafts[key];
		delete this.frozen[key];
		delete this.problems[key];
	}

	/** Apply a form action result to a cell. Returns true when it saved. */
	settle(key: string, result: { type: string; data?: Record<string, unknown> }): boolean {
		delete this.pending[key];
		if (result.type === 'success') {
			// The Sheet has it; the copy here updates a few seconds later. Until then show the new value.
			const value = typeof result.data?.value === 'string' ? result.data.value : this.drafts[key];
			const base = this.frozen[key];
			if (value !== undefined && base !== undefined && value !== base) {
				this.kept[key] = { value, base, until: Date.now() + KEEP_MS };
			}
			delete this.drafts[key];
			delete this.frozen[key];
			delete this.problems[key];
			this.saved[key] = true;
			return true;
		}
		const data = result.data ?? {};
		const current = typeof data.current === 'string' ? data.current : undefined;
		this.problems[key] = {
			message:
				typeof data.message === 'string'
					? data.message
					: 'Could not save that. Please try again in a moment.',
			current
		};
		// "Save it again" should replace what is there now, so the next try expects it.
		if (current !== undefined) this.frozen[key] = current;
		return false;
	}

	/** use:enhance callback for one cell's form. */
	enhancer(key: string): SubmitFunction {
		return () => {
			this.pending[key] = true;
			delete this.problems[key];
			delete this.saved[key];
			return async ({ result, update }) => {
				this.settle(key, result);
				// Refresh the page data either way: a refusal means the copy on screen is old.
				await update({ reset: false, refreshAll: true });
			};
		};
	}
}
