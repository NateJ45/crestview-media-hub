<script lang="ts">
	// "Saved messages": the person's own bookmarks, newest saved first. Each row says where it is
	// and who wrote it (first name), shows the words as tokens (never {@html}) and opens the message
	// in its room. "Remove" takes it off the list (the row stays in the table, marked removed).
	import { tokensOf } from '#lib/chat.js';
	import { shortWhen, toneOf } from '#lib/chat-ui.js';
	import IconTile from '../ui/IconTile.svelte';
	import BackLink from '../ui/BackLink.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';
	import type { SavedRow } from '#lib/chat-me.js';

	let {
		items,
		back,
		onremove
	}: {
		items: SavedRow[];
		back?: { href: string; label: string };
		onremove: (id: number) => void;
	} = $props();

	const now = new Date().toISOString();
</script>

<section class="saved" aria-labelledby="saved-h">
	{#if back}<div class="back"><BackLink href={back.href} label={back.label} /></div>{/if}
	<header class="head">
		<IconTile sem="chat-mentions" />
		<div>
			<h1 id="saved-h">Saved messages</h1>
			<p class="sub">Only you see this list</p>
		</div>
	</header>
	{#if items.length}
		<ul class="rows">
			{#each items as it (it.id)}
				<li class="item">
					<a class="row" href={it.href}>
						<span class="av" data-hue={toneOf(it.who)} aria-hidden="true">
							{it.who.slice(0, 1)}
						</span>
						<span class="where">{it.roomLabel}</span>
						<time class="when" datetime={it.at}>{shortWhen(it.at, now)}</time>
						<span class="who">{it.who}</span>
						<span class="words">
							{#each tokensOf(it.words) as t, i (i)}
								{#if t.t === 'emoji'}<EmojiGlyph value={t.v} />
								{:else if t.t === 'gif'}GIF
								{:else if t.t === 'mention'}<span class="at">{t.v}</span>
								{:else}{t.v}{/if}
							{/each}
						</span>
					</a>
					<button type="button" class="rm" onclick={() => onremove(it.id)}>Remove</button>
				</li>
			{/each}
		</ul>
	{:else}
		<div class="none">
			<IconTile sem="chat-mentions" size="lg" />
			<p class="lead">Nothing saved yet</p>
			<p>Open a message's menu and choose Save message to keep it here.</p>
		</div>
	{/if}
</section>

<style>
	.saved {
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow-y: auto;
	}
	.back {
		padding: var(--s-3) var(--s-4) 0;
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--s-16);
		padding: var(--s-2) var(--s-4);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline under the heading */
	}
	h1 {
		margin: 0;
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.sub {
		margin: var(--s-h) 0 0;
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.rows {
		display: grid;
		gap: var(--s-h);
		margin: 0;
		padding: var(--s-2);
		list-style: none;
	}
	.item {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		border-radius: var(--r-sm);
	}
	.item:hover {
		background: var(--sf2);
	}
	.row {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto;
		grid-template-areas:
			'av where when'
			'av who words';
		align-items: baseline;
		gap: var(--s-h) var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
	}
	.row:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -2px; /* raw-ok: the ring sits inside the row */
	}
	.av {
		grid-area: av;
		align-self: start;
		display: grid;
		place-items: center;
		width: var(--s-8);
		height: var(--s-8);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		font-size: var(--t-sm);
		font-weight: var(--w-bold);
		text-transform: uppercase;
	}
	.where {
		grid-area: where;
		min-width: 0;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		grid-area: when;
		color: var(--ink2);
		font-size: var(--t-xs);
		font-variant-numeric: tabular-nums;
	}
	.who {
		grid-area: who;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
	}
	.words {
		grid-area: words;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	.at {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.rm {
		flex: none;
		min-height: var(--tap);
		padding: 0 var(--s-3);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		font: inherit;
		font-size: var(--t-sm);
		cursor: pointer;
	}
	.rm:hover {
		background: var(--sf3);
		color: var(--ink);
	}
	.rm:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
	}
	.none {
		display: grid;
		justify-items: center;
		gap: var(--s-2);
		margin: auto;
		max-width: 22rem;
		padding: var(--s-8) var(--s-4);
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.none p {
		margin: 0;
	}
	.none .lead {
		margin-top: var(--s-2);
		color: var(--ink);
		font-size: var(--t-lg);
		font-weight: var(--w-bold);
	}
	@media (min-width: 1024px) {
		.back {
			display: none;
		}
	}
</style>
