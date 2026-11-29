<script lang="ts">
	// "Schedule of service" under This Sunday's boards: one row of the cue grid's tiles (read
	// only, each a link to that item on the order page) and a button to the whole order. It shows
	// the usual order's first items; when this week's order of worship has come in, the tiles
	// would be a guess, so it says so and leaves the items to the order page.
	// docs/DESIGN.md "Cue grid and station tiles".
	import Icon from '../Icon.svelte';
	import CueTile from '../ui/CueTile.svelte';
	import Button from '../ui/Button.svelte';
	import { KIND_ICON } from '#lib/cue-grid.js';
	import { kindLabel, numbered, type ServiceOrder } from '#lib/content/order.js';

	let {
		service,
		order,
		weekIn = false,
		href
	}: {
		service: string;
		order: ServiceOrder;
		/** This week's order of worship has come in for this service. */
		weekIn?: boolean;
		href: string;
	} = $props();

	const items = $derived(numbered(order));
	let width = $state(0);
	const MIN = 150;
	const GAP = 8;
	const fit = $derived(Math.max(1, Math.floor((width + GAP) / (MIN + GAP)) || 1));
	const shown = $derived(items.slice(0, width > 0 && width < 640 ? 8 : fit));
</script>

<section class="strip" aria-label="Schedule of service">
	<header class="sh">
		<h2><Icon name="list" size={18} stroke={2.3} />Schedule of service</h2>
		<p class="svc">
			{service}, {weekIn ? "this week's order is in" : 'the usual order'}
		</p>
		<div class="go">
			<Button variant="secondary" size="sm" {href} iconEnd="arrow-right">Full order</Button>
		</div>
	</header>
	{#if weekIn}
		<p class="note">
			This week's order of worship has come in. Open the order to see this week's items with your
			cues.
		</p>
	{:else}
		<ul class="tiles" bind:clientWidth={width}>
			{#each shown as i (i.n)}
				<li class="cell">
					<CueTile
						as="a"
						href="{href}#item-{i.n}"
						color="var(--k-{i.kind})"
						icon={KIND_ICON[i.kind]}
						label={kindLabel(i.kind)}
						num={i.n}
						reserve={false}
					>
						<span class="t-title" class:long={i.title.length > 22}>{i.title}</span>
					</CueTile>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.strip {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		min-width: 0;
		padding: var(--s-3) var(--s-4) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
	}
	.sh {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--s-1) var(--s-4);
	}
	h2 {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		margin: 0;
		font-size: var(--t-md);
		font-weight: 700;
	}
	.svc {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.go {
		margin-left: auto;
	}
	.note {
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
	.tiles {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 8px;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 9.375rem), 1fr));
		grid-auto-rows: 6.25rem;
	}
	.cell {
		display: flex;
		min-width: 0;
	}
	/* On a phone the tiles are one compact row that scrolls sideways (the whole order is one tap
	   away in the header's button). */
	@container pa (max-width: 40rem) {
		.tiles {
			grid-auto-flow: column;
			grid-template-columns: none;
			grid-auto-columns: 8.5rem;
			grid-auto-rows: 5rem;
			overflow-x: auto;
			scrollbar-width: none;
			padding: 3px;
			margin: -3px;
			mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent);
		}
	}
	:global(.strip .t-title) {
		font-size: var(--t-base);
		font-weight: 700;
		line-height: 1.2;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		overflow-wrap: break-word;
	}
</style>
