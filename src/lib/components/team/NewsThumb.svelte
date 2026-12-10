<script lang="ts">
	// A post's cover: the row thumbnail, the featured card's picture or (banner) the wide band at
	// the top of the post. A minutes post (`minutes` = the meeting date) with no cover gets the
	// reusable minutes banner: a vector drawing (static/news/minutes-banner.svg, crisp at any size)
	// under live words, so the date is real text. With no cover (or one that no longer passes the picture rule) it is a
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
		banner = false,
		minutes = ''
	}: {
		cover: { src: string; alt: string } | null;
		audience: Audience;
		feature?: boolean;
		banner?: boolean;
		/** The meeting date (yyyy-MM-dd) of a minutes post, else ''. */
		minutes?: string;
	} = $props();

	const when = $derived.by(() => {
		if (!minutes) return null;
		const d = new Date(minutes + 'T12:00:00Z');
		if (Number.isNaN(d.getTime())) return null;
		const f = (o: Intl.DateTimeFormatOptions) =>
			new Intl.DateTimeFormat('en-US', { ...o, timeZone: 'UTC' }).format(d);
		return {
			day: f({ day: 'numeric' }),
			rest: f({ month: 'long', year: 'numeric' }),
			full: f({ dateStyle: 'long' })
		};
	});
	const big = $derived(feature || banner);

	const pair = $derived.by(() => {
		const t = audienceTone(audience);
		if (t === 'neutral') return ['var(--ink2)', 'var(--sf2)'];
		if (t === 'info') return ['var(--acc)', 'var(--accbg)'];
		return [`var(--${t})`, `var(--${t}bg)`];
	});
</script>

<span
	class="thumb"
	class:feature
	class:banner
	class:art={!cover && !!when}
	style:--ink-tone={pair[0]}
	style:--bg-tone={pair[1]}
>
	{#if !cover && when}
		<img
			class="plate"
			src="/news/minutes-banner.svg"
			alt=""
			loading={banner ? 'eager' : 'lazy'}
			decoding="async"
		/>
		{#if big}
			<span class="words">
				<span class="kicker">Meeting minutes</span>
				<span class="date"><span class="day">{when.day}</span> {when.rest}</span>
			</span>
		{/if}
		<span class="sr">Meeting minutes, {when.full}</span>
	{:else if cover}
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
	.thumb.art {
		position: relative;
		background: var(
			--brand-navy,
			#032868
		); /* raw-ok: brand navy plate behind the drawing, fixed in both themes */
	}
	.plate {
		position: absolute;
		inset: 0;
		object-position: 80% 50%;
	}
	.thumb.feature .plate,
	.thumb.banner .plate {
		object-position: 70% 50%;
	}
	.words {
		position: absolute;
		inset-block: 0;
		inset-inline-start: 0;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: var(--s-2);
		padding-inline: var(--s-5);
		max-inline-size: 58%;
		text-align: start;
		color: #fdf4ed; /* raw-ok: brand cream on the navy plate */
	}
	.kicker {
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-caps);
		text-transform: uppercase;
		line-height: var(--lh-none);
		color: #8fd0f0; /* raw-ok: light blue label on the navy plate (AA on navy) */
	}
	.date {
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-tight);
	}
	.day {
		display: block;
		font-size: var(--t-display);
		font-weight: var(--w-bold);
		line-height: var(--lh-none);
		letter-spacing: var(--track-tight);
	}
	@media (min-width: 640px) {
		.words {
			padding-inline: var(--s-8);
		}
	}
	.sr {
		position: absolute;
		inline-size: 1px;
		block-size: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
