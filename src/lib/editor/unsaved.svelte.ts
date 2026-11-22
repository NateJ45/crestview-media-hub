// The "unsaved changes" guard for a focused writing screen. Call it once while the component
// is being set up (it registers SvelteKit's beforeNavigate). While `dirty()` is true:
//   - a move to another page inside the app is cancelled and `confirmLeave` turns on, so the
//     screen can show its "Leave without saving?" sheet;
//   - closing or reloading the tab asks the browser's own question (wire `onUnload` to
//     <svelte:window onbeforeunload>).
// `leaveAnyway()` goes where the person was heading; `allowLeaving()` switches the guard off
// for a move the screen makes itself (for example the redirect after a first save).
import { beforeNavigate, goto } from '$app/navigation';

export function useUnsavedGuard(dirty: () => boolean) {
	let leaving = false;
	let leaveTo: URL | null = null;
	let confirmLeave = $state(false);

	beforeNavigate(({ cancel, to, type }) => {
		if (leaving || !dirty() || type === 'leave') return;
		cancel();
		leaveTo = to?.url ?? null;
		confirmLeave = true;
	});

	return {
		/** True while the "Leave without saving?" sheet should show (bindable to a Sheet). */
		get confirmLeave() {
			return confirmLeave;
		},
		set confirmLeave(v: boolean) {
			confirmLeave = v;
		},
		/** Leave for the page the person was heading to. */
		leaveAnyway() {
			confirmLeave = false;
			leaving = true;
			if (leaveTo) void goto(leaveTo);
		},
		/** Stop guarding: the screen is about to move on by itself. */
		allowLeaving() {
			leaving = true;
		},
		/** For <svelte:window onbeforeunload>: the browser asks before the tab closes. */
		onUnload(e: BeforeUnloadEvent) {
			if (dirty() && !leaving) e.preventDefault();
		}
	};
}
