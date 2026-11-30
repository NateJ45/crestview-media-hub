<script lang="ts">
	// The two views inside the Guides tab: the guides, and the document library. Not a sixth
	// Academy tab (five is the most): a pair of chips under the tabs. `admin` for the
	// coordinator side. Render it only for someone with library.read (library.manage for admin).
	import { Chip, ChipRow } from '#lib/components/ui/index.js';

	let {
		current,
		admin = false,
		inline = false
	}: { current: 'guides' | 'documents'; admin?: boolean; inline?: boolean } = $props();
	const base = $derived(admin ? '/admin/wiki' : '/wiki');
</script>

<div class="switch" class:inline>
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
</div>

<style>
	.switch {
		margin-bottom: var(--s-4);
	}
	/* Inside a toolbar row: no margin of its own. */
	.switch.inline {
		margin-bottom: 0;
	}
</style>
