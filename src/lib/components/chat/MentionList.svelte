<script lang="ts">
	// "Mentions and replies": the messages that name you, or answer yours, newest first. Each row
	// says which kind it is in words, where it is, who wrote it (first name) and shows the words as
	// tokens (never {@html}); the whole row opens the message in its room or thread.
	import { invalidate } from '$app/navigation';
	import { tokensOf } from '#lib/chat.js';
	import { saveMentionRead } from '#lib/chat-me.js';
	import { shortWhen, toneOf } from '#lib/chat-ui.js';
	import IconTile from '../ui/IconTile.svelte';
	import Icon from '../Icon.svelte';
	import BackLink from '../ui/BackLink.svelte';
	import Button from '../ui/Button.svelte';
	import IconButton from '../ui/IconButton.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';

	interface Row {
		kind: 'mention' | 'reply';
		room: string;
		roomLabel: string;
		who: string;
		body: string;
		at: string;
		id: number;
		root: number | null;
		place: string;
		href: string;
		read?: boolean;
	}

	let {
		items,
		back
	}: {
		items: Row[];
		/** A back link, shown below 1024px only (on a phone this page is its own screen). */
		back?: { href: string; label: string };
	} = $props();

	const now = new Date().toISOString();
	// Ticks answer at once; the list is read again once the hub has kept them.
	let ticked = $state<Record<number, boolean>>({});
	const isRead = (it: Row) => ticked[it.id] ?? !!it.read;
	const unread = $derived(items.filter((i) => !(ticked[i.id] ?? !!i.read)).length);
	async function tick(it: Row) {
		const on = !isRead(it);
		if (!on) return; // A tick is one way: reading again is what the message itself is for.
		ticked[it.id] = true;
		if (await saveMentionRead(it.id)) await invalidate('chat:rooms');
		else ticked[it.id] = false;
	}
	async function tickAll() {
		for (const i of items) ticked[i.id] = true;
		if (await saveMentionRead('all')) await invalidate('chat:rooms');
		else ticked = {};
	}
</script>

<section class="mentions" aria-labelledby="mentions-h">
	{#if back}<div class="back"><BackLink href={back.href} label={back.label} /></div>{/if}
	<header class="head">
		<IconTile sem="chat-mentions" />
		<div>
			<h1 id="mentions-h">Mentions and replies</h1>
			<p class="sub">Messages that name you or answer yours, newest first</p>
		</div>
		{#if unread > 0}
			<Button variant="secondary" size="sm" onclick={tickAll}>Mark {unread} as read</Button>
		{/if}
	</header>
	{#if items.length}
		<ul class="rows">
			{#each items as it (`${it.id}-${it.kind}`)}
				<li class="item" class:done={isRead(it)}>
					<a class="row" href={it.href}>
						<span class="av" data-hue={toneOf(it.who)} aria-hidden="true">
							{it.who.slice(0, 1)}
						</span>
						<span class="kind" class:reply={it.kind === 'reply'}>
							<Icon name={it.kind === 'reply' ? 'chat' : 'user'} size={14} />
							{it.kind === 'mention' ? 'Mentioned you' : 'Replied'}
						</span>
						<span class="where">{it.place}</span>
						<span class="who">{it.who}</span>
						<span class="words">
							{#each tokensOf(it.body) as t, i (i)}
								{#if t.t === 'emoji'}<EmojiGlyph value={t.v} />
								{:else if t.t === 'gif'}GIF
								{:else if t.t === 'mention'}<span class="at">{t.v}</span>
								{:else}{t.v}{/if}
							{/each}
						</span>
						<time class="when" datetime={it.at}>{shortWhen(it.at, now)}</time>
					</a>
					{#if isRead(it)}
						<span class="was">Read</span>
					{:else}
						<IconButton icon="check" label="Mark as read" onclick={() => tick(it)} />
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<div class="none">
			<IconTile sem="chat-mentions" size="lg" />
			<p class="lead">Nothing here yet</p>
			<p>When someone mentions you with @, or replies to your message, it shows up here.</p>
		</div>
	{/if}
</section>

<style>
	.mentions {
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow-y: auto;
	}
	.back {
		padding: var(--s-3) var(--s-4) 0;
	}
	/* The same header as a room: tile, title, one quiet line, a hairline under it. */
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
	/* One message per row: the writer's initial, what happened and where, then the words. */
	.item {
		display: flex;
		align-items: center;
		gap: var(--s-1);
	}
	.item.done .row {
		opacity: 0.7; /* raw-ok: a read row rests, its words stay AA */
	}
	.was {
		flex: none;
		min-width: var(--s-10);
		color: var(--ink2);
		font-size: var(--t-xs);
		text-align: center;
	}
	.row {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: auto auto minmax(0, 1fr) auto;
		grid-template-areas:
			'av kind where when'
			'av who words words';
		align-items: baseline;
		gap: var(--s-h) var(--s-2);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
		transition: background var(--dur-1) var(--ease-out);
	}
	.row:hover {
		background: var(--sf2);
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
	.kind {
		grid-area: kind;
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		color: var(--acc);
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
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
	@media (max-width: 479.98px) {
		.row {
			grid-template-columns: auto minmax(0, 1fr) auto;
			grid-template-areas:
				'av kind when'
				'av where where'
				'av words words';
		}
		.who {
			display: none;
		}
	}
	@media (min-width: 1024px) {
		.back {
			display: none;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.row {
			transition: none;
		}
	}
</style>
