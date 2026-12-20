// The days a person has pressed on the month and not saved yet (docs/REFERENCE.md "Away dates on My
// Schedule"). Pressing only picks: one button saves, so the page can first say what they are already on.
// A day with an AV or Creative job is never picked by itself (`look` shows what it is instead), only
// inside a stretch, where the job stays theirs. Used by MonthCalendar.
import { SvelteSet } from 'svelte/reactivity';
import { daysOf, type AwayMonth, type DayPlan } from '#lib/away-days.js';

export interface AwaySave {
	add: string[];
	back: string[];
	reason: string;
	/** The page said the leaders see the reason. */
	leadersSee: boolean;
}

export class AwayPicks {
	/** Days to mark away. */
	add = new SvelteSet<string>();
	/** Days to take back. */
	back = new SvelteSet<string>();
	/** The last day picked to mark away: where a stretch starts. */
	anchor = $state('');
	/** The next press ends a stretch. */
	stretching = $state(false);
	/** A day with a job on it that was pressed. */
	look = $state('');
	reasonOpen = $state(false);
	reason = $state('');

	#away: () => AwayMonth | null;
	#plans: () => ReadonlyMap<string, DayPlan>;

	constructor(away: () => AwayMonth | null, plans: () => ReadonlyMap<string, DayPlan>) {
		this.#away = away;
		this.#plans = plans;
	}

	/** Every day already saved as away. */
	saved = $derived.by(() => new Set(this.#away()?.items.flatMap((i) => i.days) ?? []));
	count = $derived.by(() => this.add.size + this.back.size);
	/** Picked days that already have something on them, said before anything is saved. */
	clashes = $derived.by(() =>
		[...this.add]
			.sort()
			.map((date) => ({ date, plan: this.#plans().get(date) }))
			.filter((c): c is { date: string; plan: DayPlan } => !!c.plan?.words)
	);

	held(d: string): boolean {
		return !!this.#plans().get(d)?.rowId;
	}

	press(d: string) {
		this.look = '';
		if (this.stretching && this.anchor) {
			const [from, to] = d < this.anchor ? [d, this.anchor] : [this.anchor, d];
			for (const x of daysOf({ from, to })) {
				this.back.delete(x);
				if (!this.saved.has(x)) this.add.add(x);
			}
			this.stretching = false;
		} else if (this.add.has(d)) {
			this.add.delete(d);
			if (this.anchor === d) this.anchor = [...this.add].sort().at(-1) ?? '';
		} else if (this.back.has(d)) this.back.delete(d);
		else if (this.held(d)) this.look = d;
		else if (this.saved.has(d)) this.back.add(d);
		else {
			this.add.add(d);
			this.anchor = d;
		}
	}

	clear() {
		this.add.clear();
		this.back.clear();
		this.anchor = this.look = this.reason = '';
		this.stretching = this.reasonOpen = this.leadersSee = false;
	}

	/**
	 * What the words beside the box say, and what is sent: whether the leaders see the reason. Settled
	 * when the box opens, so fresh page data never changes it under someone who is already typing.
	 */
	leadersSee = $state(false);

	openReason() {
		this.leadersSee = this.#away()?.leadersSee === true;
		this.reasonOpen = true;
	}

	/** What the button sends. */
	get save(): AwaySave {
		return {
			add: [...this.add].sort(),
			back: [...this.back].sort(),
			reason: this.reason,
			leadersSee: this.leadersSee
		};
	}

	/** The other way round: days marked are taken back, days taken back go in again with their reasons. */
	undoOf(s: AwaySave): AwaySave[] {
		const out: AwaySave[] = [];
		for (const d of s.back) {
			const was = this.#away()?.items.find((i) => i.days.includes(d));
			const reason = was?.reason ?? '';
			// A reason that was theirs alone goes back as theirs alone.
			const leadersSee = was?.leadersSee === true;
			const same = out.find((o) => o.reason === reason && o.leadersSee === leadersSee);
			if (same) same.add.push(d);
			else out.push({ add: [d], back: [], reason, leadersSee });
		}
		const gone = s.add.filter((d) => !this.saved.has(d));
		if (gone.length) out.unshift({ add: [], back: gone, reason: '', leadersSee: false });
		return out;
	}
}
