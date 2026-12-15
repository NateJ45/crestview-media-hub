<script lang="ts">
	// The page's own "Show" choice as one menu, in place of a row of chips under the tab strip
	// (calmer hub: one row of switching at most, docs/DESIGN.md "Leader tabs and More"). A list of
	// values with an optional count each; picking one calls `onpick`. The trigger says the one in force.
	import Menu from './Menu.svelte';
	import { phoneWidth } from '#lib/phone-width.svelte.js';

	let {
		label = 'Show',
		options,
		value,
		onpick,
		short = false
	}: {
		label?: string;
		options: { value: string; label: string; count?: number }[];
		value: string;
		onpick: (value: string) => void;
		/** On a phone the trigger says the value alone ("Everything"), for a header with little room. */
		short?: boolean;
	} = $props();

	const phone = phoneWidth();

	const current = $derived(options.find((o) => o.value === value));
</script>

<Menu
	{label}
	align="start"
	compact={short && phone.narrow}
	value={current?.label}
	items={options.map((o) => ({
		label: o.label,
		meta: o.count,
		selected: o.value === value,
		onselect: () => onpick(o.value)
	}))}
/>
