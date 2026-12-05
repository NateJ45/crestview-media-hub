<script lang="ts">
	// The words of one message, drawn as Svelte elements (never {@html}). Each line is either quoted
	// ("> ") or not; inside it the formatting marks (`formatSpans`: **bold**, *italic*, `code`,
	// ||spoiler||) come first, and the words of each mark are then cut by `tokensOf` into text,
	// links, team emoji as pictures, @mentions and shelf or Giphy GIFs. Code keeps its words exactly.
	// A team emoji the shelf does not know stays as the typed words. GIFs start still when the
	// person turned GIF autoplay off (Settings, Accessibility).
	import { page } from '$app/state';
	import { tokensOf } from '#lib/chat.js';
	import { formatSpans, quoteLines, type ChatPrefs } from '#lib/chat-prefs.js';
	import type { Shelf } from '#lib/chat-ui.js';
	import ChatGif from './ChatGif.svelte';
	import GiphyGif from './GiphyGif.svelte';
	import Spoiler from './Spoiler.svelte';
	import { giphyPicture } from '#lib/giphy.js';

	let { body, me = '' }: { body: string; me?: string } = $props();

	const shelf = $derived(page.data.shelf as Shelf | undefined);
	const still = $derived(
		(page.data.chatMe as { prefs?: ChatPrefs } | undefined)?.prefs?.gifAutoplay === false
	);
	const lines = $derived(
		quoteLines(body).map((l) => ({
			quote: l.quote,
			spans: formatSpans(l.text).map((s) => ({ ...s, parts: s.code ? [] : tokensOf(s.v) }))
		}))
	);
	const mine = $derived(me.toLowerCase());
</script>

{#snippet words(s: (typeof lines)[number]['spans'][number])}
	{#if s.code}<code>{s.v}</code>{:else}
		{#each s.parts as t, i (i)}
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
				<span class="gif"><ChatGif id={t.id} {still} /></span>
			{:else if t.t === 'giphy'}
				{@const pic = giphyPicture(t.ref)}
				{#if pic}
					<span class="gif">
						<GiphyGif src={pic.url} width={pic.width} height={pic.height} {still} />
					</span>
				{:else}{t.v}{/if}
			{:else}{t.v}{/if}
		{/each}
	{/if}
{/snippet}

{#snippet marked(s: (typeof lines)[number]['spans'][number])}
	{#if s.bold && s.italic}<strong><em>{@render words(s)}</em></strong>
	{:else if s.bold}<strong>{@render words(s)}</strong>
	{:else if s.italic}<em>{@render words(s)}</em>
	{:else}{@render words(s)}{/if}
{/snippet}

<p class="body">
	{#each lines as l, n (n)}
		<span class="line" class:quote={l.quote}>
			{#each l.spans as s, i (i)}{#if s.spoiler}<Spoiler>
						{@render marked(s)}
					</Spoiler>{:else}{@render marked(
						s
					)}{/if}{/each}{#if !l.quote && n < lines.length - 1}{'\n'}{/if}
		</span>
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
	/* A quoted line: a bar at the start, the words a step quieter. */
	.quote {
		display: block;
		margin-block: var(--s-h);
		padding-inline-start: var(--s-3);
		border-inline-start: var(--ring-w-2) solid var(--ln2);
		color: var(--ink2);
	}
	strong {
		font-weight: var(--w-bold);
	}
	code {
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--sf2);
		box-shadow: var(--ring);
		font-family: var(--mono);
		font-size: 0.9em; /* raw-ok: code a touch smaller than the words around it */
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
