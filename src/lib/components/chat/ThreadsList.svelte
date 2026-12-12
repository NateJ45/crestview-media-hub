<script lang="ts">
	// Followed threads: one plain list, a dot and the word "new" on those with replies you have not
	// opened (never colour alone). Each row opens the thread in its room.
	import { tokensOf } from '#lib/chat.js';
	import { agoShort } from '#lib/chat-ui.js';
	import BackLink from '#lib/components/ui/BackLink.svelte';
	import IconTile from '#lib/components/ui/IconTile.svelte';
	import EmojiGlyph from './EmojiGlyph.svelte';
	import type { FollowedThread } from '#lib/server/chat.js';

	let { data }: { data: { threads: FollowedThread[] } } = $props();
	const now = new Date().toISOString();
</script>

<svelte:head><title>Threads · Chat</title></svelte:head>

<section class="threads" aria-labelledby="threads-h">
	<div class="back"><BackLink href="/my/chat" label="Rooms" /></div>
	<header class="head">
		<IconTile sem="chat-mentions" />
		<div>
			<h1 id="threads-h">Threads</h1>
			<p class="sub">Conversations you started, joined or followed, newest first</p>
		</div>
	</header>
	{#if data.threads.length}
		<ul class="rows">
			{#each data.threads as t (t.root)}
				<li>
					<a class="row" class:new={t.unread > 0} href={t.href}>
						<span class="top">
							<span class="where">{t.roomLabel}</span>
							{#if t.unread > 0}
								<span class="mark">{t.unread} new</span>
							{/if}
							<time class="when" datetime={t.lastAt}>{agoShort(t.lastAt, now).words}</time>
						</span>
						<span class="words">
							<strong>{t.who}</strong>
							{#each tokensOf(t.body) as tk, i (i)}
								{#if tk.t === 'emoji'}<EmojiGlyph value={tk.v} />
								{:else if tk.t === 'gif'}GIF
								{:else if tk.t === 'mention'}<span class="at">{tk.v}</span>
								{:else}{tk.v}{/if}
							{/each}
						</span>
						<span class="n">{t.replies} {t.replies === 1 ? 'reply' : 'replies'}</span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<div class="none">
			<p class="lead">No threads yet</p>
			<p>When you reply in a thread, or follow one, it shows up here.</p>
		</div>
	{/if}
</section>

<style>
	.threads {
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
	.row {
		display: grid;
		gap: var(--s-h);
		padding: var(--s-3);
		border-radius: var(--r-sm);
		color: var(--ink);
		text-decoration: none;
	}
	.row:hover {
		background: var(--sf2);
	}
	.row:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: -2px; /* raw-ok: the ring sits inside the row */
	}
	.top {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		min-width: 0;
	}
	.where {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		color: var(--ink2);
		font-size: var(--t-xs);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.mark {
		flex: none;
		padding: 0 var(--s-1h);
		border-radius: var(--r-xs);
		background: var(--acc);
		color: var(--on-acc, #fff); /* raw-ok: text on the accent chip */
		font-size: var(--t-xs);
		font-weight: var(--w-semi);
	}
	.when,
	.n {
		color: var(--ink2);
		font-size: var(--t-xs);
	}
	.words {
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
	.row.new .words {
		color: var(--ink);
	}
	.at {
		color: var(--acc);
		font-weight: var(--w-semi);
	}
	.none {
		display: grid;
		gap: var(--s-2);
		margin: auto;
		max-width: 22rem;
		padding: var(--s-8) var(--s-4);
		text-align: center;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.none p {
		margin: 0;
	}
	.none .lead {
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
