<script lang="ts">
	// A calm stand-in while a slow load runs (DESIGN.md "Feedback"): grey blocks in the shape
	// of what is coming, with a slow opacity pulse; under reduced motion they stay still. Never
	// a shimmer. It appears only after `delay` (300ms), so a quick load never flashes it. With
	// `delay={0}` (a streamed card) the blocks are in the server's own page, so a slow phone never
	// shows an empty card while the scripts are still on their way.
	// With `children`, it wraps the real content: the content stays until the delay passes and
	// comes back the moment `loading` ends. Without `children`, it is just the blocks.
	// Shapes: `lines` (a few lines of text), `block` (a chart or picture, `height`), `dash` (a
	// KPI band and a grid of cards), `profile` (a narrow column of cards beside a wide one), `rows`
	// (a list whose rows start with a picture or icon) and `words` (a card's list of a title over one
	// quiet line, the exact height of those rows).
	import { untrack, type Snippet } from 'svelte';

	let {
		loading = true,
		variant = 'lines',
		lines = 3,
		height = 180,
		delay = 300,
		label = 'Loading',
		children
	}: {
		loading?: boolean;
		variant?: 'lines' | 'block' | 'dash' | 'profile' | 'rows' | 'words';
		/** Lines of text; for `rows` and `words`, the number of rows. */
		lines?: number;
		height?: number;
		delay?: number;
		/** Said to screen readers while the blocks show. */
		label?: string;
		children?: Snippet;
	} = $props();

	let late = $state(untrack(() => loading && delay <= 0));
	/** Set once the blocks have shown, so only content coming back fades in (not the first paint). */
	let back = $state(false);
	$effect(() => {
		if (late) back = true;
	});
	$effect(() => {
		if (!loading) {
			late = false;
			return;
		}
		if (untrack(() => late)) return;
		const t = setTimeout(() => (late = true), delay);
		return () => clearTimeout(t);
	});
	const widths = [100, 92, 76, 84, 60];
</script>

{#snippet text(n: number)}
	{#each { length: n } as _, i (i)}
		<span class="sk line" style:width="{widths[i % widths.length]}%"></span>
	{/each}
{/snippet}

{#snippet card(h: number)}
	<div class="card">
		<span class="sk line title"></span>
		<span class="sk" style:height="{h}px"></span>
	</div>
{/snippet}

{#if loading && late}
	<div class="skel {variant}" role="status" aria-live="polite">
		<span class="visually-hidden">{label}</span>
		{#if variant === 'lines'}
			{@render text(lines)}
		{:else if variant === 'rows'}
			{#each { length: lines } as _, i (i)}
				<div class="srow">
					<span class="sk dot"></span>
					<div class="bars">
						<span class="sk line" style:width="{widths[i % widths.length]}%"></span>
						<span class="sk line" style:width="{widths[(i + 2) % widths.length] * 0.6}%"></span>
					</div>
				</div>
			{/each}
		{:else if variant === 'words'}
			{#each { length: lines } as _, i (i)}
				<div class="wrow">
					<span class="t">
						<span class="sk" style:width="{widths[(i + 2) % widths.length] * 0.7}%"></span>
					</span>
					<span class="d">
						<span class="sk" style:width="{widths[(i + 1) % widths.length] * 0.5}%"></span>
					</span>
				</div>
			{/each}
		{:else if variant === 'block'}
			<span class="sk" style:height="{height}px"></span>
			{@render text(2)}
		{:else if variant === 'dash'}
			<span class="sk band"></span>
			<div class="grid">
				{@render card(220)}
				{@render card(220)}
				{@render card(140)}
				{@render card(140)}
			</div>
		{:else}
			<span class="sk line title"></span>
			<div class="two">
				<div class="col">{@render card(90)}{@render card(120)}</div>
				<div class="col">{@render card(160)}{@render card(200)}</div>
			</div>
		{/if}
	</div>
{/if}
{#if children}
	<!-- Kept mounted under the blocks, so a load that fails returns to the page as it was. -->
	<div class="held" class:gone={loading && late} class:back aria-busy={loading}>
		{@render children()}
	</div>
{/if}

<style>
	.skel {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.sk {
		display: block;
		border-radius: var(--r-sm);
		background: var(--sf2);
		box-shadow: var(--ring);
		animation: sk-pulse 1.6s ease-in-out infinite alternate;
	}
	.line {
		height: 1em;
	}
	.title {
		width: 40%;
		height: 1.25em;
	}
	.srow {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: calc(var(--row-list) + var(--s-2));
	}
	.skel.words {
		gap: 0;
	}
	.wrow {
		display: grid;
		gap: var(--s-h);
		padding: var(--s-3) var(--s-4);
		min-height: var(--btn-h-lg);
	}
	.wrow + .wrow {
		border-top: var(--ring-w-1) solid var(--ln);
	}
	.t,
	.d {
		display: grid;
		align-items: center;
		height: 1lh;
		font-size: var(--t-base);
	}
	.d {
		font-size: var(--t-sm);
	}
	.wrow .sk {
		height: 0.7em;
	}
	.dot {
		width: 32px;
		height: 32px;
		flex: none;
		border-radius: var(--r-pill);
	}
	.bars {
		display: grid;
		gap: var(--s-2);
		flex: 1;
		min-width: 0;
	}
	.band {
		height: 96px;
		border-radius: var(--r-lg);
	}
	.grid,
	.two {
		display: grid;
		gap: var(--gutter, var(--s-4));
	}
	@media (min-width: 1024px) {
		.grid {
			grid-template-columns: 7fr 5fr;
		}
		.two {
			grid-template-columns: 1fr 2fr;
		}
	}
	.card,
	.col {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
	}
	.card {
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.held {
		display: contents;
	}
	.held.gone {
		display: none;
	}
	/* The blocks fade in, and the content fades back in when the load ends: never a snap. */
	@media (prefers-reduced-motion: no-preference) {
		.skel,
		.held.back > :global(*) {
			transition: opacity var(--dur-swap) var(--ease-out);
		}
		@starting-style {
			.skel,
			.held.back:not(.gone) > :global(*) {
				opacity: 0;
			}
		}
	}
	@keyframes sk-pulse {
		from {
			opacity: 1;
		}
		to {
			opacity: 0.55;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.sk {
			animation: none;
		}
	}
</style>
