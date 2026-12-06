// "I'll be there" and "Change answer", shared by the next-shift card and the rows of "Your
// next Sundays", so one tap behaves the same everywhere. Both write D1 only (nothing goes to
// the Sheet, nobody is emailed), so the answer flips at once, goes back with an error toast if
// the hub refuses, and the toast that thanks you carries an Undo that says the other thing.
// ("I can't make it" never gets an undo: it emails the coordinators.)
import { postAction, type BusyEnhanceOptions } from '#lib/forms/enhance.js';
import { toast } from '#lib/toast.svelte.js';
import { haptic } from '#lib/motion.js';
import { playSound } from '#lib/sound.js';
import { longDate } from '#lib/team.js';

export interface AnswerHooks {
	/** Runs before the post goes out (the card notes where focus was). */
	before?: (form: HTMLFormElement) => void;
	/** The answer flipped (or went back): the card keeps focus on its replacement button. */
	flipped?: () => void;
	/** The undo in the toast ran. */
	undone?: () => void;
}

/** The answer toast on screen for each Sunday: a newer answer replaces it, so an old
 *  "you'll be there" never sits beside "taken back" with an Undo of its own. */
const answerToast = new Map<string, number>();

export class Answers {
	/** One answer at a time: a second tap while one is out is dropped. */
	saying = $state(false);
	/** The answer as just tapped, shown before the hub replies; cleared once the data reloads. */
	said = $state<Record<string, boolean>>({});

	/** What to show for a Sunday: the tapped answer if there is one, else what the hub holds. */
	isYes(id: string, stored: boolean): boolean {
		return id in this.said ? this.said[id] : stored;
	}

	/** `use:busyEnhance` options for answering `yes` (or taking it back) for one Sunday. */
	enhance(id: string, date: string, yes: boolean, hooks: AnswerHooks = {}): BusyEnhanceOptions {
		const day = longDate(date);
		return {
			before: ({ cancel, formElement }) => {
				if (this.saying) return cancel();
				hooks.before?.(formElement);
			},
			busy: (b) => (this.saying = b),
			optimistic: () => {
				if (yes) {
					playSound('confirm');
					haptic('done');
				}
				this.said[id] = yes;
				hooks.flipped?.();
				return () => {
					delete this.said[id];
					hooks.flipped?.();
				};
			},
			after: (r) => {
				delete this.said[id];
				hooks.flipped?.();
				if (r.type !== 'success') return;
				const old = answerToast.get(id);
				if (old !== undefined) toast.dismiss(old);
				const shown = toast.show({
					// Names the Sunday, so an Undo a few seconds later is never about "it".
					message: yes
						? `Thanks, you'll be there on ${day}.`
						: `Taken back for ${day}. You're down as not yet.`,
					tone: 'ok',
					undo: async () => {
						await postAction(yes ? '/my?/unconfirm' : '/my?/confirm', { id });
						hooks.undone?.();
					}
				});
				answerToast.set(id, shown);
			}
		};
	}
}
