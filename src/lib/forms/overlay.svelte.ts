// What a frequent save shows before the hub answers (docs/DESIGN.md "Feedback", "Saves that
// show at once"). One `Overlay` per list: `shown(key, stored)` is what to draw (the tapped value
// while its post is out, else what the page data holds). Two ways in:
// - a form: `use:busyEnhance={o.enhance(key, value, { ...other options })}` sets the value as
//   the post goes out, takes it away again on a refusal (busyEnhance says why in an error toast)
//   and drops it once the reloaded data has arrived, so a row never flickers back;
// - code that posts with `fetch`: `await o.run(key, value, send)`, where `send` posts, reloads
//   the data and throws plain words when the hub refuses or cannot be reached.
// Only for actions that write D1 and nothing else: never one that emails people, uploads, signs
// in or out, needs the hub's answer to draw, or sits behind a confirm dialog.
import type { BusyEnhanceOptions } from './enhance.js';
import { NETWORK_WORDS, ROLLBACK_WORDS } from './enhance.js';
import { toast } from '#lib/toast.svelte.js';

export class Overlay<T> {
	/** The values tapped and not yet settled, by key. */
	pending = $state<Record<string, T>>({});

	/** What to draw for `key`: the tapped value while it is out, else the stored one. */
	shown(key: string, stored: T): T {
		return key in this.pending ? (this.pending[key] as T) : stored;
	}

	/** True while a tap on `key` is on its way. */
	has(key: string): boolean {
		return key in this.pending;
	}

	/** `use:busyEnhance` options that show `value` for `key` at once. `value` may be read from
	 *  the posted fields (a form with several submit buttons: `(f) => f.get('answer')`). */
	enhance(
		key: string,
		value: T | ((fields: FormData) => T),
		extra: BusyEnhanceOptions = {}
	): BusyEnhanceOptions {
		return {
			...extra,
			optimistic: (input) => {
				const theirs = extra.optimistic?.(input);
				this.pending[key] =
					typeof value === 'function' ? (value as (fields: FormData) => T)(input.formData) : value;
				return () => {
					delete this.pending[key];
					theirs?.();
				};
			},
			after: (result) => {
				// busyEnhance calls this once the page holds the reloaded data (or after a put back).
				delete this.pending[key];
				extra.after?.(result);
			}
		};
	}

	/** Show `value` for `key` while `send` runs; on a throw, put it back and toast the words. */
	async run(key: string, value: T, send: () => Promise<void>): Promise<boolean> {
		this.pending[key] = value;
		try {
			await send();
			return true;
		} catch (e) {
			// fetch throws a TypeError when the hub cannot be reached; our own refusals carry words.
			const words =
				e instanceof TypeError
					? NETWORK_WORDS
					: e instanceof Error && e.message
						? e.message
						: ROLLBACK_WORDS;
			toast.show({ message: words, tone: 'error' });
			return false;
		} finally {
			delete this.pending[key];
		}
	}
}
