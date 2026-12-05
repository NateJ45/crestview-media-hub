<script lang="ts">
	// The two views inside the Guides tab: the guides, and the document library. Not a sixth
	// Academy tab (five is the most): a pair of chips under the tabs. `admin` for the
	// coordinator side. Render it only for someone with library.read (library.manage for admin).
	// On a phone the tabs are the one row of chips (docs/DESIGN.md "One-row toolbar"), so
	// outside a FilterBar (`inline`) the pair, and any `extra` chips of the page, sit behind
	// the page's "Filter" button from 640px down (PhoneToolbar).
	import type { Snippet } from 'svelte';
	import { Chip, ChipRow } from '#lib/components/ui/index.js';
	import PhoneToolbar from '#lib/components/ui/PhoneToolbar.svelte';

	let {
		current,
		admin = false,
		inline = false,
		extra,
		active = 0,
		desktopOnly = false
	}: {
		current: 'guides' | 'documents';
		admin?: boolean;
		inline?: boolean;
		/** More chips of the page, in the same Sheet on a phone and the same row from 640px. */
		extra?: Snippet;
		/** How many of the `extra` picks are not the default (the number in "Filter (n)"). */
		active?: number;
		/** Guides home: under 640px the documents are a row in the section list instead. */
		desktopOnly?: boolean;
	} = $props();
	const base = $derived(admin ? '/admin/wiki' : '/wiki');
</script>

{#snippet pair()}
	<ChipRow label="Guides or documents">
		<Chip label="Guides" icon="book" href={base} selected={current === 'guides'} />
		<Chip
			label="Documents"
			icon="note"
			href="{base}/library"
			selected={current === 'documents'}
			tour="library-switch"
		/>
	</ChipRow>
{/snippet}

{#if desktopOnly}
	<div class="switch wide">{@render pair()}</div>
{:else if inline}
	<div class="switch inline">{@render pair()}</div>
{:else}
	<div class="switch">
		<PhoneToolbar label="Guides or documents" sheetTitle="Show" controls={pair} {extra} {active} />
	</div>
{/if}

<style>
	.switch {
		margin-bottom: var(--s-4);
	}
	/* Inside a toolbar row: no margin of its own. */
	.switch.inline {
		margin-bottom: 0;
	}
	@media (max-width: 639.98px) {
		.switch.wide {
			display: none;
		}
	}
</style>
