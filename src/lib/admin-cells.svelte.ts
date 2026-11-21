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

export class CellEdits {
	drafts = $state<Record<string, string>>({});
	frozen = $state<Record<string, string>>({});
	pending = $state<Record<string, boolean>>({});
	problems = $state<Record<string, CellProblem>>({});
	saved = $state<Record<string, boolean>>({});

	value(key: string, server: string): string {
		return this.drafts[key] ?? this.frozen[key] ?? server;
	}

	/** What the coordinator saw before changing it: sent as `expected`. */
	expected(key: string, server: string): string {
		return this.frozen[key] ?? server;
	}

	editing(key: string): boolean {
		return key in this.frozen || key in this.drafts;
	}

	focus(key: string, server: string) {
		if (!(key in this.frozen)) this.frozen[key] = server;
	}

	blur(key: string) {
		if (!this.pending[key] && !(key in this.drafts) && !(key in this.problems)) {
			delete this.frozen[key];
		}
	}

	choose(key: string, value: string) {
		this.drafts[key] = value;
		delete this.saved[key];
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
			return async ({ result, update }) => {
				this.settle(key, result);
				// Refresh the page data either way: a refusal means the copy on screen is old.
				await update({ reset: false, refreshAll: true });
			};
		};
	}
}
