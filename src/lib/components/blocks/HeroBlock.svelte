<script lang="ts">
	// The top of a page: the home page's film, reel and photo heroes, or an inner page's hero. The
	// lede may use {streamTimes} (both services and their times, live from the rota).
	import { page } from '$app/state';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { HeroBlock } from '#lib/blocks/types.js';
	import { thisSunday as fallbackSunday } from '#lib/content/hub.js';
	import HeroCover from './parts/HeroCover.svelte';
	import HeroFilm from './parts/HeroFilm.svelte';
	import HeroPage from './parts/HeroPage.svelte';
	import HeroPhoto from './parts/HeroPhoto.svelte';
	import HeroPlate from './parts/HeroPlate.svelte';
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
{:else if block.variant === 'film'}
	<HeroFilm block={{ ...block, lede }} />
{:else if block.variant === 'cover'}
	<HeroCover block={{ ...block, lede }} />
{:else if block.variant === 'plate'}
	<HeroPlate block={{ ...block, lede }} />
{:else if block.variant === 'photo'}
	<HeroPhoto block={{ ...block, lede }} />
{:else}
	<HeroPage block={{ ...block, lede }} />
{/if}
