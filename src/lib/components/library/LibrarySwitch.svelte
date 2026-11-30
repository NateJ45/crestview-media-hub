<script lang="ts">
	// The two views inside the Guides tab: the guides, and the document library. Not a sixth
	// Academy tab (five is the most): a pair of chips under the tabs. `admin` for the
	// coordinator side. Render it only for someone with library.read (library.manage for admin).
	import { Chip, ChipRow } from '#lib/components/ui/index.js';

	let { current, admin = false }: { current: 'guides' | 'documents'; admin?: boolean } = $props();
	const base = $derived(admin ? '/admin/wiki' : '/wiki');
</script>

<div class="switch" data-tour="library-switch">
	<ChipRow label="Guides or documents">
		<Chip label="Guides" icon="book" href={base} selected={current === 'guides'} />
		<Chip
			label="Documents and manuals"
			icon="note"
			href="{base}/library"
			selected={current === 'documents'}
		/>
	</ChipRow>
</div>

<style>
	.switch {
		margin-bottom: var(--s-4);
	}
</style>
