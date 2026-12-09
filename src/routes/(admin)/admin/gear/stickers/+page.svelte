<script lang="ts">
	import StickerSheet from '#lib/components/gear/StickerSheet.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head>
	<title>Gear stickers · Hub settings · Crestview Media &amp; Worship</title>
</svelte:head>

<div class="screen-only">
	<PageHeader title="Gear stickers" back={{ href: '/admin/gear', label: 'Gear' }} />
</div>
<StickerSheet stickers={data.stickers} />
