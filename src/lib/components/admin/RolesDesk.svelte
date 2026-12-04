<script lang="ts">
	// The Roles screen's desk layout: the people table, and from 1280px a sticky second column
	// holding the "Give someone a role" form. Below 1280px the form lives in a sheet instead, so
	// the column is not drawn and whatever carries `.give-open` (the header button) shows.
	import type { Snippet } from 'svelte';

	let { children, aside, label }: { children: Snippet; aside: Snippet; label: string } = $props();
</script>

<div class="roles-desk">
	<div class="stack roles-left">{@render children()}</div>
	<aside class="roles-give" aria-label={label}>{@render aside()}</aside>
</div>

<style>
	.roles-desk {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	/* The table never runs on under the panel beside it (T4): it stays in its own column. */
	.roles-left {
		min-width: 0;
		overflow-x: clip;
		overflow-clip-margin: var(--s-2);
	}
	.roles-give {
		display: none;
		min-width: 0;
	}
	@media (min-width: 1280px) {
		.roles-desk {
			grid-template-columns: minmax(0, 1fr) minmax(0, 28rem);
			align-items: start;
		}
		.roles-give {
			display: block;
			position: sticky;
			top: var(--s-4);
		}
		:global(.give-open) {
			display: none;
		}
	}
</style>
