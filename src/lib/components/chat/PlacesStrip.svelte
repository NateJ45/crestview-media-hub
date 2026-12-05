<script lang="ts">
	// The phone's places strip (below 1024px, DESIGN.md "Chat on a phone"): a narrow column of
	// round tiles down the left of the chat home. Messages on top (direct messages, only while
	// chatDirect is on), "You" (mentions, asks and tools), a divider, then one tile per area (This
	// Sunday, each team you are in, Leaders, Everyone). A tile is its area's icon in the area's hue,
	// with the name read out; unread is a small neutral pip on the tile's edge (never red, and the
	// count is read out too). The chosen tile has a bar beside it and `aria-current`.
	import { sem as lookup } from '#lib/semantics.js';
	import type { PlaceTile } from '#lib/chat-ui.js';
	import Icon from '../Icon.svelte';

	let {
		top,
		areas,
		current
	}: {
		/** Messages and You, above the divider. */
		top: PlaceTile[];
		areas: PlaceTile[];
		current: string;
	} = $props();
</script>

{#snippet tile(t: PlaceTile)}
	{@const s = lookup(t.sem)}
	<li>
		<a
			class="t"
			class:on={t.key === current}
			href={t.href}
			data-hue={s.hue}
			aria-current={t.key === current ? 'page' : undefined}
			data-sveltekit-replacestate={t.href.startsWith('/my/chat?') ? '' : undefined}
			data-sveltekit-noscroll
			title={t.label}
		>
			<span class="face" aria-hidden="true"><Icon name={s.icon} size={22} stroke={2.1} /></span>
			<span class="visually-hidden">
				{t.label}{t.unread ? `, ${t.unread} unread` : ''}
			</span>
			{#if t.unread}<span class="pip" aria-hidden="true"></span>{/if}
		</a>
	</li>
{/snippet}

<nav class="strip" aria-label="Chat places">
	<ul>
		{#each top as t (t.key)}{@render tile(t)}{/each}
	</ul>
	{#if top.length && areas.length}<hr />{/if}
	<ul>
		{#each areas as t (t.key)}{@render tile(t)}{/each}
	</ul>
</nav>

<style>
	.strip {
		flex: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--s-2);
		width: calc(var(--s-12) + var(--s-5));
		padding: var(--s-3) 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		background: var(--sf);
		scrollbar-width: none;
	}
	ul {
		display: grid;
		gap: var(--s-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
	hr {
		width: var(--s-8);
		margin: 0;
		border: 0;
		border-top: var(--ring-w-2) solid var(--ln2);
	}
	.t {
		position: relative;
		display: grid;
		place-items: center;
		width: var(--s-12);
		height: var(--s-12);
		border-radius: var(--r-pill);
		background: var(--huebg);
		color: var(--hue);
		text-decoration: none;
		transition:
			border-radius var(--dur-1) var(--ease-out),
			background var(--dur-1) var(--ease-out);
	}
	/* The chosen place: a squarer tile in its full hue, with a bar on the strip's edge. */
	.t.on {
		border-radius: var(--r-lg);
		box-shadow: inset 0 0 0 var(--ring-w-2) var(--hue);
	}
	.t.on::before {
		content: '';
		position: absolute;
		inset-inline-start: calc(var(--s-3) * -1 + var(--s-h) * -1);
		width: var(--s-1);
		height: var(--s-8);
		border-radius: 0 var(--r-pill) var(--r-pill) 0;
		background: var(--ink);
	}
	.t:focus-visible {
		outline: 3px solid var(--acc); /* raw-ok: the focus ring's width, as every kit control */
		outline-offset: 2px; /* raw-ok: the ring sits just outside the round tile */
	}
	/* Unread: a small neutral pip on the tile's edge, ringed in the strip colour. */
	.pip {
		position: absolute;
		top: 0;
		inset-inline-end: 0;
		width: var(--s-3);
		height: var(--s-3);
		border-radius: var(--r-pill);
		background: var(--ink);
		box-shadow: 0 0 0 var(--ring-w-2) var(--sf);
	}
	@media (prefers-reduced-motion: reduce) {
		.t {
			transition: none;
		}
	}
</style>
