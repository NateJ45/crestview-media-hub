<script lang="ts">
	// Sub-navigation for the coordinator pages: a segmented row under the page header.
	// The active marker is one named element, so it glides to the new page on navigation
	// (reduced motion: it simply appears). Wraps into a tidy grid on phones; nothing hides.
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import { adminPagesFor, currentAdminPage } from './nav.js';

	const current = $derived(currentAdminPage(page.url.pathname));
	// Only the pages this person may open (editors and church staff see fewer).
	const shown = $derived(adminPagesFor(page.data.myRoles));
</script>

<nav aria-label="Coordinator pages" class="sub">
	<!-- Phones: one row showing where you are; open it for the other pages. -->
	{#key current.href}
		<details class="phone">
			<summary>
				<Icon name={current.icon} size={20} />
				<span class="sum-text">
					<span class="sum-label">Coordinator pages</span>{current.label}
				</span>
				<span class="chev" aria-hidden="true"><Icon name="chevron" size={20} /></span>
			</summary>
			<ul>
				{#each shown as p (p.href)}
					{@const on = p.href === current.href}
					<li>
						<a href={p.href} class="tab" class:on aria-current={on ? 'page' : undefined}>
							<Icon name={p.icon} size={20} />
							<span>{p.label}</span>
						</a>
					</li>
				{/each}
			</ul>
		</details>
	{/key}
	<ul class="wide">
		{#each shown as p (p.href)}
			{@const on = p.href === current.href}
			<li>
				<a href={p.href} class="tab" class:on aria-current={on ? 'page' : undefined}>
					{#if on}<span class="mark" aria-hidden="true"></span>{/if}
					<Icon name={p.icon} size={20} />
					<span>{p.label}</span>
				</a>
			</li>
		{/each}
	</ul>
</nav>

<style>
	.phone {
		display: none;
	}
	@media (max-width: 639px) {
		.wide {
			display: none !important;
		}
		.phone {
			display: block;
			background: var(--sf);
			border-radius: var(--r-lg);
			box-shadow: var(--e-1);
		}
		summary {
			display: flex;
			align-items: center;
			gap: var(--s-3);
			min-height: var(--btn-h);
			padding: var(--s-2) var(--s-4);
			list-style: none;
			cursor: pointer;
			color: var(--acc);
			font-weight: 700;
			border-radius: var(--r-lg);
		}
		summary::-webkit-details-marker {
			display: none;
		}
		summary :global(svg) {
			color: var(--sky);
			flex: none;
		}
		summary:focus-visible {
			outline: 3px solid var(--acc);
			outline-offset: 2px;
		}
		.sum-text {
			flex: 1;
			display: flex;
			flex-direction: column;
			line-height: 1.25;
		}
		.sum-label {
			font-size: var(--t-sm);
			font-weight: 600;
			color: var(--ink3);
		}
		.chev {
			display: inline-flex;
			transform: rotate(90deg);
			transition: transform var(--dur-2) var(--ease-out);
		}
		.chev :global(svg) {
			color: var(--ink3);
		}
		details[open] .chev {
			transform: rotate(-90deg);
		}
		.phone ul {
			margin: 0 var(--s-2) var(--s-2);
		}
		.phone .tab.on {
			background: var(--sf);
			box-shadow: var(--e-1);
		}
	}
	.sub {
		margin: calc(var(--s-2) * -1) 0 var(--s-6);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: var(--s-1);
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--s-1);
		background: var(--sf2);
		border: 1px solid var(--ln);
		border-radius: calc(var(--r-md) + var(--s-1));
	}
	@media (min-width: 640px) {
		ul {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	@media (min-width: 1280px) {
		ul {
			display: flex;
			flex-wrap: wrap;
			width: fit-content;
			max-width: 100%;
		}
	}
	.tab {
		position: relative;
		isolation: isolate;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		min-height: 48px;
		padding: 0 var(--s-4);
		border-radius: var(--r-md);
		color: var(--ink2);
		font-size: var(--t-sm);
		font-weight: 600;
		text-decoration: none;
		white-space: nowrap;
		transition:
			color var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press);
	}
	.tab :global(svg) {
		flex: none;
		color: var(--ink3);
		transition: color var(--dur-1) var(--press);
	}
	@media (hover: hover) {
		.tab:hover:not(.on) {
			background: color-mix(in srgb, var(--sf) 60%, transparent);
			color: var(--ink);
		}
	}
	.tab:active:not(.on) {
		transform: scale(0.97);
	}
	.tab:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.tab.on {
		color: var(--acc);
		font-weight: 700;
	}
	.tab.on :global(svg) {
		color: var(--sky);
	}
	/* White pill with a hairline ring and a short sky bar under the label: shape, not only colour. */
	.mark {
		position: absolute;
		inset: 0;
		z-index: -1;
		border-radius: inherit;
		background: var(--sf);
		box-shadow: var(--e-1);
		view-transition-name: admin-tab;
		pointer-events: none;
	}
	.mark::after {
		content: '';
		position: absolute;
		left: var(--s-4);
		right: var(--s-4);
		bottom: 6px;
		height: 3px;
		border-radius: 3px;
		background: var(--sky);
	}
	@media (prefers-reduced-motion: reduce) {
		.chev,
		.tab,
		.tab :global(svg) {
			transition: none;
		}
		.tab:active:not(.on) {
			transform: none;
		}
	}
</style>
