<script lang="ts">
	// "Mentions and replies": the messages that name you, or answer yours, newest first. Each row
	// says which kind it is in words, where it is, who wrote it (first name) and shows the words as
	// tokens (never {@html}); the whole row opens the message in its room or thread.
	import { tokensOf } from '#lib/chat.js';
	import { shortWhen } from '#lib/chat-ui.js';
	import Icon from '../Icon.svelte';
	import BackLink from '../ui/BackLink.svelte';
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
</script>

<section class="mentions" aria-labelledby="mentions-h">
	{#if back}<div class="back"><BackLink href={back.href} label={back.label} /></div>{/if}
	<h1 id="mentions-h">Mentions and replies</h1>
	{#if items.length}
		<ul class="rows">
			{#each items as it (`${it.id}-${it.kind}`)}
				<li>
					<a class="row" href={it.href}>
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
				</li>
			{/each}
		</ul>
	{:else}
		<div class="none">
			<span class="badge" aria-hidden="true"><Icon name="chat" size={22} /></span>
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
		padding: var(--s-4);
		overflow-y: auto;
	}
	.back {
		margin-bottom: var(--s-2);
	}
	h1 {
		margin: 0 0 var(--s-3);
		font-size: var(--t-lg);
		font-weight: var(--w-semi);
		letter-spacing: var(--track-head);
		line-height: var(--lh-head);
	}
	.rows {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.row {
		display: grid;
		grid-template-columns: auto 1fr auto;
		grid-template-areas:
			'kind where when'
			'who words words';
		gap: var(--s-1) var(--s-3);
		padding: var(--s-3) var(--s-2);
		border-bottom: 1px solid var(--ln); /* raw-ok: a hairline between rows */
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
		font-size: var(--t-sm);
		line-height: var(--lh-body);
		overflow-wrap: anywhere;
	}
	.at {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.none {
		margin: auto;
		max-width: 22rem;
		padding: var(--s-8) var(--s-2);
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-sm);
		line-height: var(--lh-body);
	}
	.none p {
		margin: 0;
	}
	.badge {
		display: inline-grid;
		place-items: center;
		width: var(--s-10);
		height: var(--s-10);
		margin-bottom: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--accbg);
		color: var(--acc);
	}
	.lead {
		margin-bottom: var(--s-1);
		color: var(--ink);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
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
