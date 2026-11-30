<script lang="ts">
	import PanicCards from '#lib/components/panic/PanicCards.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// On a phone an open card takes the screen: the page's own heading steps back.
	let open = $state<string | null>(null);
</script>

<svelte:head><title>Something's wrong · Crestview Media Team</title></svelte:head>

<div class="page-wrap page-col">
	<div class="panic-head" class:away={!!open}>
		<PageHeader title="Something's wrong" back={{ href: '/my/gear', label: 'Gear' }} />
	</div>
	<PanicCards deck={data.deck} start={data.start} onselect={(slug) => (open = slug)} />
</div>
