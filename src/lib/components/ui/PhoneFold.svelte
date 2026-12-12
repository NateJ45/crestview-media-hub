<script lang="ts">
	// A long block that a phone should not have to scroll past (an email preview): below 640px it
	// waits behind one secondary button ("Show the preview", `aria-expanded`), opened with the
	// `expand` motion (a fade under reduced motion); from 640px it shows as it always did and the
	// button is not drawn. The block stays in the page either way, hidden by CSS, so a phone sees
	// no flash of it before scripts run. DESIGN.md "Phone fold".
	import type { Snippet } from 'svelte';
	import { expand } from '#lib/motion.js';
	import Button from './Button.svelte';

	let {
		id,
		show,
		hide,
		children
	}: {
		/** The block's id, for `aria-controls`. */
		id: string;
		/** The button's words while shut ("Show the preview"). */
		show: string;
		/** Its words while open ("Hide the preview"). */
		hide: string;
		children: Snippet;
	} = $props();
	let open = $state(false);
</script>

<div class="pf-toggle">
	<Button
		variant="secondary"
		icon="eye"
		aria-expanded={open}
		aria-controls={id}
		onclick={() => (open = !open)}
	>
		{open ? hide : show}
	</Button>
</div>
<div {id} class="pf" class:open>
	{#key open}
		<div in:expand>{@render children()}</div>
	{/key}
</div>

<style>
	.pf-toggle {
		display: none;
	}
	@media (max-width: 639.98px) {
		.pf-toggle {
			display: flex;
		}
		.pf:not(.open) {
			display: none;
		}
	}
</style>
