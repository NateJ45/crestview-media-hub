<script lang="ts">
	// The week, step by step, with "Sunday at a glance" beside it. Service times and the
	// streamed service come live from the rota; the block holds the words.
	import { page } from '$app/state';
	import { fillTokens } from '#lib/blocks/tokens.js';
	import type { StepsBlock } from '#lib/blocks/types.js';
	import Icon from '#lib/components/Icon.svelte';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import {
		jobs,
		livestreamUrl,
		streamedService,
		thisSunday as fallbackSunday
	} from '#lib/content/hub.js';
	import type { Crew } from '#lib/content/sunday.js';
	import { timelineMotion } from '#lib/components/public/page-motion.js';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let { block }: { block: StepsBlock } = $props();
	const thisSunday = $derived(page.data.sunday ?? fallbackSunday);
	const live = $derived(streamedService(thisSunday.services));
	const crewName = (c: Crew) =>
		c === 'team' ? 'Whole team' : (jobs.find((j) => j.key === c)?.name ?? c);
	const solid = (c: Crew | undefined) => (!c || c === 'team' ? 'var(--acc)' : `var(--${c}solid)`);
	const tone = (c: Crew) => (c === 'team' ? 'info' : c);
	const toneOf = (name: string) => (name === 'Traditional' ? 'svcT' : 'svcC');
</script>

<div class="layout">
	<div class="tl" use:timelineMotion>
		<div class="rail" aria-hidden="true"><span class="fill"></span></div>
		<ol class="timeline" aria-label="The week, step by step">
			{#each block.items as step, i (step.title)}
				<li class="step" style:--c={solid(step.tags[0])}>
					<span class="node" aria-hidden="true">
						<Icon name={step.icon as IconName} size={24} />
					</span>
					<div class="content">
						<p class="when">
							<span class="num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
							{step.meta}
						</p>
						<h2 class="title">{step.title}</h2>
						<p class="text">{step.text}</p>
						<p class="tags">
							{#each step.tags as tag (tag)}
								<Badge tone={tone(tag)} dot={tag !== 'team'}>{crewName(tag)}</Badge>
							{/each}
						</p>
					</div>
				</li>
			{/each}
			{#if live}
				<li class="step end" style:--c="var(--streamsolid)">
					<span class="node" aria-hidden="true"><Icon name="live" size={24} /></span>
					<p class="end-text">{fillTokens(block.endText, { liveTime: live.time })}</p>
				</li>
			{/if}
		</ol>
	</div>

	<aside class="side">
		<Card pad="lg" label={block.asideTitle}>
			<h2 class="side-h">{block.asideTitle}</h2>
			<ul class="svc">
				{#each thisSunday.services as s (s.name)}
					<li>
						<span class="svc-time">{s.time}</span>
						<span class="svc-text">
							<Badge tone={toneOf(s.name)} dot>{s.name}</Badge>
							<span>{s.room}</span>
						</span>
					</li>
				{/each}
			</ul>
			<p class="side-text">{block.asideText}</p>
			{#if live && livestreamUrl}
				<Button href={livestreamUrl} variant="secondary" icon="play" full>Watch live</Button>
			{/if}
		</Card>
	</aside>
</div>

<style>
	.layout {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--s-6);
		align-items: start;
	}
	@media (min-width: 1280px) {
		.layout {
			grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
		}
	}
	.tl {
		position: relative;
	}
	/* The rail that joins the steps; its fill grows with the scroll (full without motion). */
	.rail {
		position: absolute;
		top: var(--s-6);
		bottom: var(--s-6);
		left: 23px; /* raw-ok: offset or padding tied to this element's own geometry, no space step */
		width: 3px;
		border-radius: var(--r-pill);
		background: var(--ln2);
		overflow: hidden;
	}
	.fill {
		display: block;
		width: 100%;
		height: 100%;
		background: var(--sky);
		transform-origin: top;
	}
	.timeline {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-12);
	}
	.step {
		position: relative;
		display: grid;
		grid-template-columns: 48px minmax(0, 1fr);
		gap: var(--s-4);
		align-items: start;
	}
	.node {
		position: relative;
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		border-radius: var(--r-pill);
		background: var(--c);
		color: var(--sf);
		box-shadow: 0 0 0 6px var(--bg); /* raw-ok: ring or edge in a per-element colour or width; no ring token takes a colour (reported for wave 2) */
		transition: transform var(--dur-2) var(--ease-spring);
	}
	@media (hover: hover) {
		.step:hover .node {
			transform: scale(1.08);
		}
	}
	.content {
		display: grid;
		gap: var(--s-3);
		min-width: 0;
	}
	.when {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-4);
		font-weight: var(--w-bold);
		color: var(--ink2);
	}
	/* The step's number, big, in the sans; it takes the step's colour once the line passes. */
	.num {
		font-family: var(--sans);
		font-size: var(--pub-display-1);
		font-weight: var(--w-medium);
		line-height: 0.9; /* raw-ok: numeral set tighter than --lh-none */
		letter-spacing: var(--track-tight);
		color: var(--ink3);
		transition: color var(--dur-3) var(--ease-out);
	}
	.step:global([data-done]) .num {
		color: var(--ink);
	}
	.title {
		font-family: var(--sans);
		font-weight: var(--w-medium);
		font-size: var(--pub-statement);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.text {
		max-width: 40rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-read);
		color: var(--ink2);
		text-wrap: pretty;
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.end {
		align-items: center;
	}
	.end-text {
		font-size: var(--t-md);
		font-weight: var(--w-bold);
		color: var(--ink);
	}

	.side-h {
		font-family: var(--sans);
		font-weight: var(--w-medium);
		font-size: var(--t-lg);
	}
	.svc {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-3);
	}
	.svc li {
		min-width: 0;
		flex-wrap: wrap;
		display: flex;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-3) var(--s-4);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.svc-time {
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		font-variant-numeric: tabular-nums;
		min-width: 4.2ch;
	}
	.svc-text {
		display: grid;
		gap: var(--s-1);
		justify-items: start;
		color: var(--ink2);
	}
	.side-text {
		line-height: var(--lh-read);
		color: var(--ink2);
	}

	@media (min-width: 1280px) {
		.side {
			position: sticky;
			top: var(--s-6);
		}
		.step {
			gap: var(--s-6);
		}
	}
	@media (max-width: 479.98px) {
		.step {
			grid-template-columns: 36px minmax(0, 1fr);
			gap: var(--s-3);
		}
		.node {
			width: 36px;
			height: 36px;
		}
		.node :global(svg) {
			width: 20px;
			height: 20px;
		}
		.rail {
			left: var(--s-4);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.node,
		.num {
			transition: none;
		}
	}
</style>
