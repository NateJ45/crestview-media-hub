<script lang="ts">
	// "Sundays you could shadow": the next ordinary Sundays from the rota mirror, dates and service
	// times only (no slot, gap or name). Each tile is a /try?sunday= link, so the shell opens the
	// "Try a Sunday" dialog with that date filled in (and /try itself without scripts). A strip of
	// date tiles, after the catalogue's calendar month strip. DESIGN.md "Recruiting blocks".
	import type { LiveData, ShadowSundaysBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import { withAmPm } from '#lib/team.js';
	import InlineText from './InlineText.svelte';

	let { block, sundays }: { block: ShadowSundaysBlock; sundays: NonNullable<LiveData['sundays']> } =
		$props();
	const headId = $derived(`${block.id}-h`);
	const shown = $derived(sundays.slice(0, Math.max(2, Math.min(8, block.count ?? 4))));
	const times = (s: (typeof sundays)[number]) =>
		s.services.map((x) => withAmPm(x.time)).join(' and ');
</script>

<section class="shadow" id={block.id} aria-labelledby={headId}>
	<div class="intro">
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>
	{#if shown.length}
		<ul class="tiles" role="list">
			{#each shown as s (s.isoDate)}
				<li>
					<a class="tile" href="/try?sunday={s.isoDate}" aria-label="Shadow on Sunday, {s.date}">
						<span class="month">{s.month}</span>
						<span class="day">{s.day}</span>
						<span class="dow">Sunday</span>
						<span class="times">{times(s)}</span>
						<span class="pick">Pick this one <Icon name="arrow-right" size={16} /></span>
					</a>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="empty">{block.emptyText}</p>
	{/if}
	<p class="act">
		<a class="link" href={block.button.href}>
			{block.button.label}<Icon name="arrow-right" size={18} />
		</a>
	</p>
</section>

<style>
	/* Beside a self-spaced band the frame adds no space, so the section brings its own. */
	:global(.page-wrap[data-rhythm='flush']) > .shadow {
		padding-block: var(--pub-section);
	}
	/* After the first-Sunday band (same surface, its own padding) the gap is already there. */
	:global(.page-wrap[data-rhythm='flush'] > .day) + .shadow {
		padding-top: 0;
	}
	.shadow {
		display: grid;
		gap: var(--pub-stack-2);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
	}
	.intro {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 46rem;
	}
	h2 {
		margin: 0;
	}
	.lede,
	.empty {
		margin: 0;
		max-width: 34em;
		font-size: var(--pub-lede);
		line-height: 1.45;
		color: var(--pub-quiet);
	}
	.lede :global(strong) {
		color: var(--pub-ink);
		font-weight: 600;
	}
	.tiles {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: var(--pub-grid-gap);
	}
	@media (min-width: 768px) {
		.tiles {
			grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
		}
	}
	.tile {
		display: grid;
		gap: var(--s-1);
		align-content: start;
		height: 100%;
		min-height: 44px;
		padding: var(--pub-card-pad);
		border-radius: var(--r-lg);
		background: var(--pub-paper);
		box-shadow: inset 0 0 0 1px var(--pub-rule);
		color: var(--pub-ink);
		text-decoration: none;
		transition:
			box-shadow var(--dur-2) var(--ease-out),
			transform var(--dur-2) var(--ease-out);
	}
	.tile:hover {
		box-shadow: inset 0 0 0 2px var(--pub-accent);
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.tile:hover {
			transform: translateY(-2px);
		}
		.tile:hover .pick :global(svg) {
			transform: translateX(3px);
		}
	}
	.tile:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 2px;
	}
	.month {
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--pub-quiet);
	}
	.day {
		font-size: clamp(2.75rem, 6vw, 4rem);
		font-weight: 700;
		line-height: 1;
		letter-spacing: -0.03em;
		font-variant-numeric: tabular-nums;
	}
	.dow {
		font-weight: 600;
	}
	.times {
		font-size: var(--t-sm);
		line-height: 1.4;
		color: var(--pub-quiet);
	}
	.pick {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		margin-top: var(--s-2);
		font-size: var(--t-sm);
		font-weight: 700;
		color: var(--acc);
	}
	.pick :global(svg) {
		transition: transform var(--dur-2) var(--ease-out);
	}
	.act {
		margin: 0;
	}
	.link {
		display: inline-flex;
		align-items: center;
		gap: var(--s-1);
		min-height: var(--tap);
		font-weight: 700;
		color: var(--acc);
		text-underline-offset: 3px;
	}
</style>
