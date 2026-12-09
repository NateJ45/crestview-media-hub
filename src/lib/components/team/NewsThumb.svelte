<script lang="ts">
	// A post's picture on the Team news list: its first picture when it has one, else a drawn
	// panel in the audience's colour with the news icon (no text: the audience chip beside it
	// carries the word). Decoration only, so the picture has no alt: the title is the link's name.
	// DESIGN.md "Team news page".
	import Icon from '#lib/components/Icon.svelte';
	import { audienceTone } from '#lib/news-view.js';
	import type { Audience } from '#lib/announcements.js';

	let {
		picture,
		audience,
		feature = false
	}: { picture: string | null; audience: Audience; feature?: boolean } = $props();

	const pair = $derived.by(() => {
		const t = audienceTone(audience);
		if (t === 'neutral') return ['var(--ink2)', 'var(--sf2)'];
		if (t === 'info') return ['var(--acc)', 'var(--accbg)'];
		return [`var(--${t})`, `var(--${t}bg)`];
	});
</script>

<span class="thumb" class:feature style:--ink-tone={pair[0]} style:--bg-tone={pair[1]}>
	{#if picture}
		<img src={picture} alt="" loading="lazy" decoding="async" />
	{:else}
		<Icon name="mail" size={feature ? 32 : 24} stroke={2} />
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
		border-radius: var(--r-lg) var(--r-lg) 0 0;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
