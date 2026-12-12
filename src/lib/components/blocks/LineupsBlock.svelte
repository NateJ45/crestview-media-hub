<script lang="ts">
	// The Worship page's programme (public lift step 11, 2026-12-12): the band and the choir as two
	// billed line-ups, like a page of a concert programme. Each is a ruled list of PARTS (an
	// instrument or a voice, never a person) with one line on what it asks, an optional quiet word
	// "Wanted" a leader sets on a part, and a Try link that opens the form with the Worship team
	// and that choice picked. Type only: no pictures, no numerals, in the worship colour. Patterns
	// from Details: ruled rows with a title left and words right (Zypsy, EchoFi), a billed list
	// (Offforum). DESIGN.md "Worship programme page".
	import type { LineupsBlock } from '#lib/blocks/types.js';
	import { lineupHref } from '#lib/blocks/programme.js';
	import Button from '#lib/components/ui/Button.svelte';
	import { tryHref } from '#lib/content/involved.js';
	import InlineText from './InlineText.svelte';

	let { block }: { block: LineupsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
	const wanted = $derived(block.wantedText?.trim() || 'Wanted');
</script>

<section class="lu" id={block.id} aria-labelledby={headId}>
	<div class="top">
		{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
		<h2 class="pub-display-2" id={headId}>{block.title}</h2>
		{#if block.lede}<p class="lede"><InlineText text={block.lede} /></p>{/if}
	</div>

	<div class="bill">
		{#each block.items as l (l.job + l.title)}
			<article class="act" id={l.job === 'choir' ? 'choir' : 'band'} aria-label={l.title}>
				<p class="kicker"><span class="bar" aria-hidden="true"></span>{l.kicker}</p>
				<h3>{l.title}</h3>
				{#if l.text}<p class="text">{l.text}</p>{/if}
				{#if l.parts.length}
					<ul class="parts" aria-label="{l.title}, parts">
						{#each l.parts as p, i (i)}
							<li class="part">
								<span class="name">{p.name}</span>
								<span class="what">{p.text}</span>
								{#if p.wanted}<span class="want">{wanted}</span>{/if}
							</li>
						{/each}
					</ul>
				{/if}
				{#if l.cta}
					<div class="go">
						<Button href={lineupHref(tryHref, l.job)} iconEnd="arrow-right">{l.cta}</Button>
					</div>
				{/if}
			</article>
		{/each}
	</div>
</section>

<style>
	.lu {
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
	.bill {
		display: grid;
		gap: var(--pub-stack-2);
		min-width: 0;
	}
	.act {
		display: grid;
		align-content: start;
		gap: var(--s-3);
		min-width: 0;
		scroll-margin-top: var(--pub-anchor);
	}
	.kicker {
		margin: 0;
		display: flex;
		align-items: center;
		gap: var(--s-2);
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
		color: var(--ink2);
	}
	.bar {
		width: var(--s-5);
		height: var(--s-1);
		border-radius: var(--r-pill);
		background: var(--worship);
	}
	h3 {
		margin: 0;
		font-size: var(--t-2xl);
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
	.parts {
		list-style: none;
		margin: var(--s-2) 0 0;
		padding: 0;
		border-top: var(--ring-w-2) solid var(--pub-ink);
	}
	.part {
		display: grid;
		gap: var(--s-1);
		padding-block: var(--s-3);
		border-bottom: var(--ring-w-1) solid var(--pub-rule);
		min-width: 0;
	}
	.name {
		font-size: var(--t-lg);
		font-weight: var(--w-medium);
		letter-spacing: var(--track-head);
		color: var(--ink);
	}
	.what {
		line-height: var(--lh-body);
		color: var(--ink2);
		min-width: 0;
	}
	.want {
		justify-self: start;
		font-size: var(--t-sm);
		font-weight: var(--w-medium);
		color: var(--worship);
		border-bottom: var(--ring-w-1) solid var(--worship);
	}
	.go {
		margin-top: var(--s-2);
	}

	@media (min-width: 720px) {
		.bill {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			gap: var(--pub-grid-gap);
		}
		/* A hairline between the two billings, like the fold of a programme. */
		.act + .act {
			padding-inline-start: var(--pub-grid-gap);
			border-inline-start: var(--ring-w-1) solid var(--pub-rule);
		}
		.part {
			grid-template-columns: minmax(0, 8.5rem) minmax(0, 1fr) auto;
			column-gap: var(--s-4);
			align-items: baseline;
		}
	}
</style>
