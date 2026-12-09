<script lang="ts">
	// A post's cover: the row thumbnail, the featured card's picture or (banner) the wide band at
	// the top of the post. With no cover (or one that no longer passes the picture rule) it is a
	// drawn panel in the audience's colour with the news icon (no text: the audience chip beside it
	// carries the word), so nothing is ever empty. The alt is the library picture's own words, empty
	// when it has none (the title is the link's name). The box is reserved, so nothing shifts as
	// the picture loads. DESIGN.md "Team news page".
	import Icon from '#lib/components/Icon.svelte';
	import { audienceTone } from '#lib/news-view.js';
	import type { Audience } from '#lib/announcements.js';

	let {
		cover,
		audience,
		feature = false,
		banner = false
	}: {
		cover: { src: string; alt: string } | null;
		audience: Audience;
		feature?: boolean;
		banner?: boolean;
	} = $props();

	const pair = $derived.by(() => {
		const t = audienceTone(audience);
		if (t === 'neutral') return ['var(--ink2)', 'var(--sf2)'];
		if (t === 'info') return ['var(--acc)', 'var(--accbg)'];
		return [`var(--${t})`, `var(--${t}bg)`];
	});
</script>

<span class="thumb" class:feature class:banner style:--ink-tone={pair[0]} style:--bg-tone={pair[1]}>
	{#if cover}
		<img src={cover.src} alt={cover.alt} loading={banner ? 'eager' : 'lazy'} decoding="async" />
	{:else}
		<Icon name="mail" size={feature || banner ? 32 : 24} stroke={2} />
	{/if}
</span>

<style>
	.thumb {
		display: grid;
		place-items: center;
		flex: none;
		width: var(--s-16);
		height: var(--s-16);
		overflow: hidden;
		border-radius: var(--r-sm);
		background: var(--bg-tone);
		color: var(--ink-tone);
	}
	.thumb.feature {
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		border-radius: 0; /* the card around it rounds and clips the corners */
	}
	.thumb.banner {
		width: 100%;
		height: auto;
		aspect-ratio: 16 / 9;
		border-radius: var(--r-lg);
	}
	@media (min-width: 640px) {
		.thumb.banner {
			aspect-ratio: 16 / 7;
		}
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
