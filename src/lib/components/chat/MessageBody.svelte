<script lang="ts">
	// The words of one message, drawn as Svelte elements (never {@html}). The body is cut into
	// blocks (`blocksOf`: lines with quotes, a fenced code block with a Copy button, bullet and
	// numbered lists); inside a line the formatting marks (`formatSpans`: **bold**, *italic*,
	// ~~strike~~, `code`, ||spoiler||, [words](https://link)) come first, and the words of each
	// mark are then cut by `tokensOf` into text, links, team emoji as pictures, @mentions, room
	// pills and shelf or Giphy GIFs. Code keeps its words exactly. A team emoji the shelf does not
	// know stays as the typed words. One to three emoji alone draw large. GIFs start still when the
	// person turned GIF autoplay off (Settings, Accessibility).
	import { page } from '$app/state';
	import { emojiOnly, tokensOf } from '#lib/chat.js';
	import { blocksOf, formatSpans, type ChatPrefs } from '#lib/chat-prefs.js';
	import type { RoomItem, Shelf } from '#lib/chat-ui.js';
	import Icon from '../Icon.svelte';
	import ChatGif from './ChatGif.svelte';
	import GiphyGif from './GiphyGif.svelte';
	import Spoiler from './Spoiler.svelte';
	import { giphyPicture } from '#lib/giphy.js';

	let {
		body,
		me = '',
		onmention,
		isPerson
	}: {
		body: string;
		me?: string;
		/** A @name that is a person opens their card (a button, so keys reach it); omitted: plain words. */
		onmention?: (name: string, el: HTMLElement) => void;
		/** Which @names are people (not @room or @leaders). */
		isPerson?: (name: string) => boolean;
	} = $props();

	const shelf = $derived(page.data.shelf as Shelf | undefined);
	const rooms = $derived((page.data.chatRooms as { rooms?: RoomItem[] } | undefined)?.rooms ?? []);
	const still = $derived(
		(page.data.chatMe as { prefs?: ChatPrefs } | undefined)?.prefs?.gifAutoplay === false
	);
	const spansOf = (text: string) =>
		formatSpans(text).map((s) => ({ ...s, parts: s.code || s.href ? [] : tokensOf(s.v) }));
	type SpanOf = ReturnType<typeof spansOf>[number];
	type Row = { quote: boolean; spans: SpanOf[] };
	type RowBlock =
		| { k: 'lines'; rows: Row[] }
		| { k: 'code'; text: string }
		| { k: 'ul'; rows: SpanOf[][] }
		| { k: 'ol'; rows: SpanOf[][] };
	const blocks = $derived<RowBlock[]>(
		blocksOf(body).map((b): RowBlock => {
			if (b.k === 'code') return b;
			if (b.k === 'lines')
				return {
					k: 'lines',
					rows: b.lines.map((l) => ({ quote: l.quote, spans: spansOf(l.text) }))
				};
			return b.k === 'ul'
				? { k: 'ul', rows: b.items.map(spansOf) }
				: { k: 'ol', rows: b.items.map(spansOf) };
		})
	);
	const mine = $derived(me.toLowerCase());
	const big = $derived(emojiOnly(body));

	let copied = $state(false);
	let copyTimer: ReturnType<typeof setTimeout> | undefined;
	async function copy(text: string) {
		try {
			await navigator.clipboard.writeText(text);
			copied = true;
		} catch {
			return;
		}
		clearTimeout(copyTimer);
		copyTimer = setTimeout(() => (copied = false), 1600);
	}
</script>

{#snippet words(s: SpanOf)}
	{#if s.code}<code>{s.v}</code>
	{:else if s.href}<a href={s.href} target="_blank" rel="noopener noreferrer">{s.v}</a>
	{:else}
		{#each s.parts as t, i (i)}
			{#if t.t === 'link'}
				<a href={t.href} target="_blank" rel="noopener noreferrer">{t.v}</a>
			{:else if t.t === 'emoji'}
				{@const e = shelf?.emoji.find((x) => x.code === t.code)}
				{#if e}
					<img class="team" src={e.url} alt={t.v} title={e.label} draggable="false" />
				{:else}{t.v}{/if}
			{:else if t.t === 'room'}
				{@const r = rooms.find((x) => x.id === t.id)}
				{#if r}
					<a class="roompill" href="/my/chat/r/{r.id}">
						<span aria-hidden="true">#</span>{r.label}
					</a>
				{:else}<span class="roompill off">a room</span>{/if}
			{:else if t.t === 'mention'}
				{#if onmention && isPerson?.(t.v)}
					<button
						type="button"
						class="mention pill"
						class:me={t.v.slice(1).toLowerCase() === mine}
						data-first={t.v.slice(1)}
						onclick={(e) => onmention(t.v, e.currentTarget)}
					>
						{t.v}
					</button>
				{:else}
					<span class="mention" class:me={t.v.slice(1).toLowerCase() === mine}>{t.v}</span>
				{/if}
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

{#snippet marked(s: SpanOf)}
	{#if s.strike}<s>{@render inner(s)}</s>{:else}{@render inner(s)}{/if}
{/snippet}

{#snippet inner(s: SpanOf)}
	{#if s.bold && s.italic}<strong><em>{@render words(s)}</em></strong>
	{:else if s.bold}<strong>{@render words(s)}</strong>
	{:else if s.italic}<em>{@render words(s)}</em>
	{:else}{@render words(s)}{/if}
{/snippet}

{#snippet run(spans: SpanOf[])}
	{#each spans as s, i (i)}{#if s.spoiler}<Spoiler>
				{@render marked(s)}
			</Spoiler>{:else}{@render marked(s)}{/if}{/each}
{/snippet}

<div class="body" class:big>
	{#each blocks as b, n (n)}
		{#if b.k === 'code'}
			<div class="codeblock">
				<button
					type="button"
					class="copy"
					aria-label={copied ? 'Copied' : 'Copy the code'}
					onclick={() => void copy(b.text)}
				>
					<Icon name={copied ? 'check' : 'copy'} size={14} />
					<span>{copied ? 'Copied' : 'Copy'}</span>
				</button>
				<pre><code>{b.text}</code></pre>
			</div>
		{:else if b.k === 'ul'}
			<ul class="list">
				{#each b.rows as r, i (i)}<li>{@render run(r)}</li>{/each}
			</ul>
		{:else if b.k === 'ol'}
			<ol class="list">
				{#each b.rows as r, i (i)}<li>{@render run(r)}</li>{/each}
			</ol>
		{:else}
			<p class="lines">
				{#each b.rows as l, i (i)}<span class="line" class:quote={l.quote}>
						{@render run(l.spans)}
					</span>{#if !l.quote && i < b.rows.length - 1}{'\n'}{/if}{/each}
			</p>
		{/if}
	{/each}
</div>

<style>
	.body {
		margin: 0;
		font-size: var(--chat-text, var(--t-base));
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	.lines {
		margin: 0;
		white-space: pre-wrap;
	}
	/* One to three emoji alone: large, with nothing else drawn around them. */
	.big {
		font-size: var(--t-xl);
		line-height: var(--lh-snug);
	}
	s {
		text-decoration-thickness: 0.08em; /* raw-ok: strike-through weight, a type detail */
	}
	.list {
		margin: var(--s-h) 0;
		padding-inline-start: var(--s-6);
	}
	.list li {
		padding-inline-start: var(--s-h);
	}
	/* A fenced code block: a mono box that scrolls sideways inside itself, Copy at its corner. */
	.codeblock {
		position: relative;
		margin-block: var(--s-1);
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
	}
	.codeblock pre {
		margin: 0;
		padding: var(--s-2) var(--s-3);
		overflow-x: auto;
		font-family: var(--mono);
		font-size: 0.9em; /* raw-ok: code a touch smaller than the words around it */
		line-height: var(--lh-snug);
		white-space: pre;
	}
	.codeblock code {
		padding: 0;
		background: none;
		box-shadow: none;
		font-size: inherit;
	}
	.copy {
		position: absolute;
		inset-block-start: var(--s-1);
		inset-inline-end: var(--s-1);
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--s-8);
		padding: 0 var(--s-2);
		border: 0;
		border-radius: var(--r-xs);
		background: var(--card);
		color: var(--ink2);
		box-shadow: var(--ring);
		font: inherit;
		font-size: var(--t-xs);
		cursor: pointer;
		opacity: 0;
		transition:
			opacity var(--dur-1) var(--ease-out),
			color var(--dur-1) var(--ease-out);
	}
	.codeblock:hover .copy,
	.copy:focus-visible,
	.codeblock:focus-within .copy {
		opacity: 1;
	}
	.copy:hover {
		color: var(--ink);
	}
	@media (pointer: coarse) {
		.copy {
			opacity: 1;
			min-height: var(--s-12);
		}
	}
	.roompill {
		display: inline-flex;
		align-items: baseline;
		padding: 0 var(--s-1);
		border-radius: var(--r-xs);
		background: var(--accbg);
		color: var(--acc);
		font-weight: var(--w-medium);
		text-decoration: none;
	}
	a.roompill:hover {
		text-decoration: underline;
	}
	.roompill.off {
		background: var(--sf2);
		color: var(--ink2);
	}
	@media (prefers-reduced-motion: reduce) {
		.copy {
			transition: none;
		}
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
	/* A person's mention is a button: it opens their card, and hovering shows a small one. */
	button.mention {
		border: 0;
		font: inherit;
		font-weight: var(--w-medium);
		cursor: pointer;
	}
	button.mention:hover {
		text-decoration: underline;
		text-underline-offset: 0.15em; /* raw-ok: underline gap, a type detail */
	}
	button.mention:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 1px; /* raw-ok: the ring sits just outside the control */
	}
	/* Your own name: a stronger wash and a firmer weight, so it catches the eye in a long room. */
	.me {
		background: color-mix(in srgb, var(--acc) 22%, transparent);
		color: var(--ink); /* the wash behind a message that mentions you is tinted too: ink keeps AA */
		font-weight: var(--w-semi);
	}
	.gif {
		display: block;
		margin-block: var(--s-1);
		white-space: normal;
	}
</style>
