// The "unsaved changes" guard for a focused writing screen. Call it once while the component
// is being set up (it registers SvelteKit's beforeNavigate). While `dirty()` is true:
//   - a move to another page inside the app is stopped and the person is asked. A screen with its
//     own sheet (one that offers "Save first") binds it to `confirmLeave`; every other screen gets
//     the shared one (`LeaveSheet`), so a link never just does nothing;
//   - closing or reloading the tab asks the browser's own question (wire `onUnload` to
//     <svelte:window onbeforeunload>).
// `leaveAnyway()` goes where the person was heading; `allowLeaving()` switches the guard off
// for a move the screen makes itself (for example the redirect after a first save).
import { mount } from 'svelte';
import { beforeNavigate, goto } from '$app/navigation';

export const LEAVE_TITLE = 'Leave without saving?';
export const LEAVE_WORDS = 'Your changes are not saved yet. If you leave now they are lost.';

/** What the shared sheet shows: one question at a time, for the screen that is open. */
class Leaving {
	open = $state(false);
	go: () => void = () => {};
}
export const leaving = new Leaving();

// Put on the page the first time it is needed, so no screen carries a sheet it may never show.
let sheet: Promise<unknown> | null = null;
function ask(go: () => void) {
	leaving.go = go;
	leaving.open = true;
	sheet ??= import('./LeaveSheet.svelte').then((m) => mount(m.default, { target: document.body }));
	sheet.catch(() => {
		// No connection to fetch it with: the browser's own question does.
		sheet = null;
		leaving.open = false;
		if (confirm(`${LEAVE_TITLE} ${LEAVE_WORDS}`)) go();
	});
}

export function useUnsavedGuard(dirty: () => boolean) {
	let left = false;
	let leaveTo: URL | null = null;
	let confirmLeave = $state(false);
	/** The screen draws its own sheet: it has read `confirmLeave`. */
	let own = false;

	function leaveAnyway() {
		confirmLeave = false;
		left = true;
		if (leaveTo) void goto(leaveTo);
	}

	beforeNavigate(({ cancel, to, type }) => {
		if (left || !dirty() || type === 'leave') return;
		cancel();
		leaveTo = to?.url ?? null;
		if (own) confirmLeave = true;
		else ask(leaveAnyway);
	});

	return {
		/** True while the screen's own "Leave without saving?" sheet should show (bindable to a Sheet).
		 *  Reading it says the screen has one; without it the shared sheet asks. */
		get confirmLeave() {
			own = true;
			return confirmLeave;
		},
		set confirmLeave(v: boolean) {
			confirmLeave = v;
		},
		/** Leave for the page the person was heading to. */
		leaveAnyway,
		/** Stop guarding: the screen is about to move on by itself. */
		allowLeaving() {
			left = true;
		},
		/** For <svelte:window onbeforeunload>: the browser asks before the tab closes. */
		onUnload(e: BeforeUnloadEvent) {
			if (dirty() && !left) e.preventDefault();
		}
	};
}
