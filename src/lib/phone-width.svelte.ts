// True under 640px (the same line `Toolbar` and `FilterBar` use for their "Filter" Sheet), so a
// page can hand a control row to the Sheet on a phone and keep it inline from 640px. Call it
// while a component initialises; it reads false on the server and flips on mount, like the kit.
import { onMount } from 'svelte';

export function phoneWidth() {
	let narrow = $state(false);
	onMount(() => {
		const mq = matchMedia('(max-width: 639px)');
		const sync = () => (narrow = mq.matches);
		sync();
		mq.addEventListener('change', sync);
		return () => mq.removeEventListener('change', sync);
	});
	return {
		get narrow() {
			return narrow;
		}
	};
}
