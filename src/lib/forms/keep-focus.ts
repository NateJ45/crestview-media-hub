// A save leaves the keyboard where it was (DESIGN.md "Focus stays put"). SvelteKit moves focus to
// the top of the page after every post that succeeds, and a button that is disabled while it saves
// loses it too. So `busyEnhance` remembers what the keyboard was on as the form was sent, and gives
// it back once the answer is drawn. Only for a keyboard: a finger or a mouse sees no change.
import { tick } from 'svelte';
import { toast } from '#lib/toast.svelte.js';

const TYPED = 'textarea, input:not([type="checkbox"]):not([type="radio"])';

/** What the keyboard is on as `form` is sent: the control in it, or the button that sent it. */
export function keyboardPlace(form: Element, pressed?: HTMLElement | null): HTMLElement | null {
	if (typeof document === 'undefined' || toast.lastInput !== 'keyboard') return null;
	const at = document.activeElement as HTMLElement | null;
	const el = at && form.contains(at) ? at : (pressed ?? null);
	// On a phone, a text field would open the keyboard on the screen again.
	return el && matchMedia('(pointer: coarse)').matches && el.matches(TYPED) ? null : el;
}

/** Back to it, unless focus has gone somewhere on purpose or the control has gone. */
export async function giveBack(el: HTMLElement | null): Promise<void> {
	if (!el) return;
	await tick();
	const at = document.activeElement;
	if (el.isConnected && (!at || at === document.body)) el.focus({ preventScroll: true });
}
