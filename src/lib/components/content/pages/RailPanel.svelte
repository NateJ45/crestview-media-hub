<script lang="ts">
	// One panel in the page editor's rail: a header (a worded way back when it was opened from
	// the sections list, the title, one quiet line, an action), a body that scrolls inside the
	// rail on a wide screen, and an optional pinned foot (Done). One panel shows at a time.
	import type { Snippet } from 'svelte';
	import Icon from '#lib/components/Icon.svelte';

	let {
		title,
		sub,
		about,
		back,
		action,
		foot,
		flush = false,
		tour,
		children
	}: {
		title: string;
		/** One quiet line under the title. */
		sub?: string;
		/** What this is, after everything you can change: for when the fields do not say it. */
		about?: string;
		/** The way back to the list this panel was opened from. */
		back?: { label: string; onclick: () => void };
		action?: Snippet;
		foot?: Snippet;
		/** The body brings its own padding (a list of rows that run edge to edge). */
		flush?: boolean;
		tour?: string;
		children: Snippet;
	} = $props();

	const uid = $props.id();
</script>

<section class="rp" aria-labelledby="{uid}-h" data-tour={tour}>
	<header>
		{#if back}
			<button type="button" class="back" onclick={back.onclick}>
				<span class="flip" aria-hidden="true"><Icon name="chevron" size={18} /></span>
				{back.label}
			</button>
		{/if}
		<div class="line">
			<div class="id">
				<h2 id="{uid}-h" tabindex="-1">{title}</h2>
				{#if sub}<p>{sub}</p>{/if}
			</div>
			{#if action}<div class="act">{@render action()}</div>{/if}
		</div>
	</header>
	<!-- The block keeps a list row's own way out (ListRow) from playing when the whole panel goes:
	     the panel you left stayed on screen above the one you opened, for an eighth of a second. -->
	<div class="body" class:flush>
		{#if children}{@render children()}{/if}
		{#if about}<p class="about">{about}</p>{/if}
	</div>
	{#if foot}<footer>{@render foot()}</footer>{/if}
</section>

<style>
	.rp {
		display: flex;
		flex-direction: column;
		min-width: 0;
		min-height: 0;
		max-height: 100%;
		border-radius: var(--r-lg);
		background: var(--card);
		box-shadow: var(--ring);
		overflow: hidden;
	}
	header {
		flex: none;
		padding: var(--s-3) var(--s-4);
		border-bottom: 1px solid var(--ln);
	}
	.back {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--btn-h-sm);
		margin: 0 0 var(--s-1) calc(-1 * var(--s-1h));
		padding: 0 var(--s-2) 0 var(--s-1);
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--acc);
		font: inherit;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		cursor: pointer;
	}
	.back:hover {
		background: var(--accbg);
	}
	.back:focus-visible,
	h2:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.line {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.id {
		flex: 1;
		min-width: 0;
	}
	h2 {
		margin: 0;
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-snug);
		border-radius: var(--r-xs);
	}
	.id p {
		margin: var(--s-h) 0 0;
		font-size: var(--t-sm);
		color: var(--ink3);
	}
	.act {
		display: inline-flex;
		flex: none;
		align-items: center;
		gap: var(--s-1);
	}
	.body {
		display: grid;
		gap: var(--s-4);
		align-content: start;
		min-height: 0;
		padding: var(--s-4);
	}
	.about {
		margin: 0;
		padding-top: var(--s-3);
		border-top: 1px solid var(--ln);
		font-size: var(--t-sm);
		color: var(--ink2);
	}
	.body.flush {
		gap: 0;
		padding: 0;
	}
	footer {
		display: flex;
		flex: none;
		align-items: center;
		justify-content: flex-end;
		gap: var(--s-2);
		padding: var(--s-3) var(--s-4);
		border-top: 1px solid var(--ln);
	}
	@media (min-width: 1024px) {
		.body {
			overflow-y: auto;
			overscroll-behavior: contain;
		}
	}
</style>
