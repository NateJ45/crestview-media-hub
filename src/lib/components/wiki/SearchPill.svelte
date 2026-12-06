<script lang="ts">
	// The guides home's one way into the guide search (2026-12-05 polish): a wide search field
	// look, on every width, like a help centre's "How can we help?". It opens the same search
	// as Ctrl K (wiki/WikiSearch); the hint says so from 1024px, where there is a keyboard.
	import Icon from '#lib/components/Icon.svelte';
	import { openSearch } from '#lib/components/wiki/search-state.svelte.js';

	let { count = 0 }: { count?: number } = $props();
</script>

<button type="button" class="find" data-tour="guides-search" onclick={() => openSearch()}>
	<span class="ic"><Icon name="search" size={20} /></span>
	<span class="tx">
		Search {count ? `${count} guides` : 'the guides'}
		<span class="hint">for a job, a fault or a piece of kit</span>
	</span>
	<span class="kbd" aria-hidden="true">Ctrl K</span>
</button>

<style>
	.find {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		width: 100%;
		min-height: var(--btn-h-lg);
		padding: 0 var(--s-2) 0 var(--s-4);
		border: 0;
		border-radius: var(--r-pill);
		background: var(--sf);
		box-shadow: var(--ring-firm);
		color: var(--ink2);
		font: inherit;
		text-align: left;
		cursor: text;
		transition: box-shadow var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.find:hover {
			box-shadow: var(--ring-firm), var(--elev-raised);
		}
	}
	.find:focus-visible {
		outline: 3px solid var(--sky);
		outline-offset: 2px;
	}
	.ic {
		display: inline-flex;
		color: var(--ink3);
	}
	.tx {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: var(--w-semi);
	}
	.hint {
		display: none;
		font-weight: var(--w-regular);
		color: var(--ink3);
	}
	.kbd {
		display: none;
		padding: var(--s-h) var(--s-2);
		border-radius: var(--r-xs);
		background: var(--sf2);
		color: var(--ink2);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	@media (min-width: 720px) {
		.hint {
			display: inline;
		}
	}
	@media (min-width: 1024px) {
		.kbd {
			display: inline-block;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.find {
			transition: none;
		}
	}
</style>
