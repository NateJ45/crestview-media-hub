<script lang="ts">
	// The top of a page: the full-bleed home photo hero, or the plain page header. The lede
	// may use {streamTimes} (both services and their times, live from the rota).
	import { page } from '$app/state';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import { Badge, PageHeader } from '#lib/components/ui/index.js';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';
	import HeroPhoto from './parts/HeroPhoto.svelte';
	import HeroReel from './parts/HeroReel.svelte';

	let { block }: { block: HeroBlock } = $props();
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	const streamTimes = $derived(
		thisSunday.services.map((s) => `${s.name} at ${s.time}`).join(' and ')
	);
	const lede = $derived(fillTokens(block.lede, { streamTimes }));
</script>

{#if block.variant === 'reel'}
	<HeroReel block={{ ...block, lede }} />
{:else if block.variant === 'photo'}
	<HeroPhoto block={{ ...block, lede }} />
{:else if block.badges.length}
	<PageHeader title={block.title} {lede}>
		{#snippet meta()}
			{#each block.badges as badge, i (i)}
				<Badge tone={i === 0 ? 'ok' : undefined}>{badge}</Badge>
			{/each}
		{/snippet}
	</PageHeader>
{:else}
	<PageHeader title={block.title} {lede} />
{/if}
