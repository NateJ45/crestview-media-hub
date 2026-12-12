<script lang="ts">
	// "What you'd do" on the Creative page (public lift step 10): the two jobs facing each other,
	// each in its own colour (a bar on top and a pale tint, the name in plain ink), with what a
	// shoot is like, the kit, what you learn and the time it asks as ruled rows, and a Try link
	// that opens the form with the Creative team and that job picked. Patterns from Details: two
	// facing columns of services (Storey, Good Is the New Cool), numbered ruled rows (PDA).
	// DESIGN.md "Portfolio page".
	import type { JobPairBlock } from '#lib/blocks/types.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { tryHref } from '#lib/content/involved.js';
	import { jobDetails } from '#lib/content/jobs.js';
	import InlineText from './InlineText.svelte';

	let { block }: { block: JobPairBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const nameOf = (key: string) => jobDetails.find((j) => j.key === key)?.name ?? key;
</script>

<section class="jp" id={block.id} aria-labelledby={headId}>
	<div class="top">
		{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
		<h2 class="pub-display-2" id={headId}>{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>

	<div class="pair">
		{#each block.columns as c (c.job)}
			<article
				class="col"
				id="job-{c.job}"
				style:--c="var(--{c.job}solid)"
				style:--t="var(--{c.job}bg)"
			>
				<p class="tag"><span class="bar" aria-hidden="true"></span>{nameOf(c.job)}</p>
				<h3>{c.heading}</h3>
				<p class="text">{c.text}</p>
				{#if c.facts.length}
					<dl class="facts">
						{#each c.facts as f, i (i)}
							<div class="fact">
								<dt>{f.label}</dt>
								<dd>{f.text}</dd>
							</div>
						{/each}
					</dl>
				{/if}
				{#if c.cta}
					<div class="act">
						<Button href="{tryHref}?team=creative&job={c.job}" iconEnd="arrow-right">
							{c.cta}
						</Button>
					</div>
				{/if}
			</article>
		{/each}
	</div>
</section>

<style>
	.jp {
		padding-block: var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		display: grid;
		gap: var(--pub-stack-2);
		color: var(--pub-ink);
		min-width: 0;
	}
	.top {
		display: grid;
		gap: var(--pub-stack-1);
		max-width: 48rem;
		min-width: 0;
	}
	.top h2 {
		margin: 0;
		overflow-wrap: break-word;
	}
	.eyebrow {
		margin: 0;
		color: var(--pub-quiet);
	}
	.lede {
		margin: 0;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.pair {
		display: grid;
		gap: var(--pub-grid-gap);
		min-width: 0;
	}
	.col {
		display: grid;
		align-content: start;
		gap: var(--s-3);
		padding: var(--pub-card-pad);
		border-top: var(--s-1) solid var(--c);
		border-radius: var(--r-md);
		background: var(--t);
		min-width: 0;
		scroll-margin-top: var(--pub-anchor);
	}
	.tag {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
		text-transform: none;
		color: var(--ink);
	}
	.bar {
		width: var(--s-4);
		height: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--c);
	}
	h3 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-medium);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-head);
		text-wrap: balance;
	}
	.text {
		margin: 0;
		max-width: 34rem;
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.facts {
		margin: var(--s-2) 0 0;
		display: grid;
	}
	.fact {
		display: grid;
		gap: var(--s-1);
		padding-block: var(--s-3);
		border-top: var(--ring-w-1) solid var(--pub-rule);
	}
	dt {
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--ink);
	}
	dd {
		margin: 0;
		line-height: var(--lh-body);
		color: var(--ink2);
		max-width: 34rem;
	}
	.act {
		margin-top: var(--s-2);
	}

	@media (min-width: 720px) {
		.pair {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			align-items: stretch;
		}
		.fact {
			grid-template-columns: minmax(0, 7rem) minmax(0, 1fr);
			gap: var(--s-4);
		}
	}
</style>
