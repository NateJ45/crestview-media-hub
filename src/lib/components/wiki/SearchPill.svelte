<script lang="ts">
	// The phone's way into the guide search (wave 2.8): one wide pill under the chips on the
	// guides home. The header button takes over from 1024px, so there is only ever one
	// "Search the guides" on screen.
	import Icon from '#lib/components/Icon.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';
</script>

<button type="button" class="pill" data-tour="guides-search" onclick={() => openSearch()}>
	<Icon name="search" size={20} />Search the guides
</button>

<style>
	.pill {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		width: 100%;
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-4);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font: inherit;
		font-weight: var(--w-semi);
		text-align: left;
		cursor: pointer;
	}
	.pill:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	@media (min-width: 1024px) {
		.pill {
			display: none;
		}
	}
</style>
