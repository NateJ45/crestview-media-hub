<script lang="ts">
	// A record opened beside its list: from 1024px a drawer on the right with the page still
	// readable behind a light veil; below that a bottom sheet with a drag handle. It is `Sheet`
	// with those choices made (`side="right"`, `veil="light"`, a worded Close), kept under its
	// own name so the pages that open a record say what they mean. New code may use either.
	import type { Snippet } from 'svelte';
	import Sheet from './Sheet.svelte';

	let {
		open = $bindable(false),
		title,
		children,
		footer,
		closeLabel = 'Close'
	}: {
		open?: boolean;
		title: string;
		children: Snippet;
		footer?: Snippet;
		closeLabel?: string;
	} = $props();
</script>

<Sheet bind:open {title} {footer} {closeLabel} side="right" veil="light">
	{@render children()}
</Sheet>
