<script lang="ts">
	// A guided fix: one help card a step at a time (docs/DESIGN.md "Guided fixes"). Reached from
	// "Walk me through it" on the search help card and on an open card at /my/help.
	import GuidedFix from '#lib/components/panic/GuidedFix.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<svelte:head><title>{data.card.title} · Crestview Media &amp; Worship</title></svelte:head>

<div class="page-wrap page-col">
	{#key data.card.slug}
		<GuidedFix card={data.card} start={data.step} exitHref="/my/help?card={data.card.slug}" />
	{/key}
</div>
