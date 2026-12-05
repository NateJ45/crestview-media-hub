<script lang="ts">
	// The words of one message, drawn from `tokensOf` as Svelte elements (never {@html}): text,
	// links, team emoji as pictures, @mentions and shelf GIFs. A team emoji the shelf does not know
	// stays as the typed words.
	import { page } from '$app/state';
	import { tokensOf } from '#lib/chat.js';
	import type { Shelf } from '#lib/chat-ui.js';
	import ChatGif from './ChatGif.svelte';
	import GiphyGif from './GiphyGif.svelte';
	import { giphyPicture } from '#lib/giphy.js';

	let { body, me = '' }: { body: string; me?: string } = $props();

	const shelf = $derived(page.data.shelf as Shelf | undefined);
	const parts = $derived(tokensOf(body));
	const mine = $derived(me.toLowerCase());
</script>

<p class="body">
	{#each parts as t, i (i)}
		{#if t.t === 'link'}
			<a href={t.href} target="_blank" rel="noopener noreferrer">{t.v}</a>
		{:else if t.t === 'emoji'}
			{@const e = shelf?.emoji.find((x) => x.code === t.code)}
			{#if e}
				<img class="team" src={e.url} alt={t.v} title={e.label} draggable="false" />
			{:else}{t.v}{/if}
		{:else if t.t === 'mention'}
			<span class="mention" class:me={t.v.slice(1).toLowerCase() === mine}>{t.v}</span>
		{:else if t.t === 'gif'}
			<span class="gif"><ChatGif id={t.id} /></span>
		{:else if t.t === 'giphy'}
			{@const pic = giphyPicture(t.ref)}
			{#if pic}
				<span class="gif"><GiphyGif src={pic.url} width={pic.width} height={pic.height} /></span>
			{:else}{t.v}{/if}
		{:else}{t.v}{/if}
	{/each}
</p>

<style>
	.body {
		margin: 0;
		font-size: var(--chat-text, var(--t-base));
		line-height: var(--lh-body);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	a {
		color: var(--acc);
		text-underline-offset: 0.15em; /* raw-ok: underline gap, a type detail */
	}
	.team {
		display: inline-block;
		width: 1.375em;
		height: 1.375em;
		object-fit: contain;
		vertical-align: -0.35em;
	}
	.mention {
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-medium);
	}
	/* Your own name: a stronger wash and a firmer weight, so it catches the eye in a long room. */
	.me {
		background: color-mix(in srgb, var(--acc) 22%, transparent);
		font-weight: var(--w-semi);
	}
	.gif {
		display: block;
		margin-block: var(--s-1);
		white-space: normal;
	}
</style>
