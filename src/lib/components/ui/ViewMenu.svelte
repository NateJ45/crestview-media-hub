<script lang="ts">
	// The page's own "Show" choice as one menu, in place of a row of chips under the tab strip
	// (calmer hub: one row of switching at most, docs/DESIGN.md "Leader tabs and More"). A list of
	// values with an optional count each; picking one calls `onpick`. The trigger says the one in force.
	import Menu from './Menu.svelte';

	let {
		label = 'Show',
		options,
		value,
		onpick
	}: {
		label?: string;
		options: { value: string; label: string; count?: number }[];
		value: string;
		onpick: (value: string) => void;
	} = $props();

	const current = $derived(options.find((o) => o.value === value));
</script>

<Menu
	{label}
	align="start"
	value={current?.label}
	items={options.map((o) => ({
		label: o.label,
		meta: o.count,
		selected: o.value === value,
		onselect: () => onpick(o.value)
	}))}
/>
