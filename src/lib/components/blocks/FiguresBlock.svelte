<script lang="ts">
	// The numbers band on home: three or four totals as very large numerals on ruled rows, a small
	// label on the left. The true number is in the server render and is what a screen reader reads;
	// with scripts and motion allowed, each numeral rolls up from zero once when its row first
	// enters view (a tiny rAF counter, no layout shift: tabular figures in a box sized by the final
	// digits). Reduced motion keeps the number still. Counts only, never a name. Patterns from
	// Revelatio's ruled stats and Number Flow's digit roll (DESIGN.md "Numbers band").
	import { figureRows } from '#lib/blocks/figures.js';
	import type { FiguresBlock, LiveData } from '#lib/blocks/types.js';
	import { onMount } from 'svelte';

	let { block, live }: { block: FiguresBlock; live: LiveData } = $props();
	const rows = $derived(figureRows(block, live));
	const headId = $derived(`${block.id}-h`);
	// Row key to the number drawn now; missing means "the true one" (the server render).
	let shown = $state<Record<string, number>>({});
	let list = $state<HTMLElement>();

	onMount(() => {
		if (
			!list ||
			matchMedia('(prefers-reduced-motion: reduce)').matches ||
			!('IntersectionObserver' in window)
		)
			return;
		const targets = new Map(rows.map((r) => [r.key, r.value]));
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					if (!e.isIntersecting) continue;
					io.unobserve(e.target);
					const key = (e.target as HTMLElement).dataset.key ?? '';
					const to = targets.get(key) ?? 0;
					const t0 = performance.now();
					const ms = 1100;
					const step = (now: number) => {
						const p = Math.min(1, (now - t0) / ms);
						shown[key] = Math.round(to * (1 - Math.pow(1 - p, 3)));
						if (p < 1) requestAnimationFrame(step);
					};
					shown[key] = 0;
					requestAnimationFrame(step);
				}
			},
			{ threshold: 0.6 }
		);
		for (const li of list.querySelectorAll('li')) io.observe(li);
		return () => io.disconnect();
	});
</script>

<section class="figures" id={block.id} aria-labelledby={headId}>
	<div class="head">
		{#if block.eyebrow}<p class="eyebrow">{block.eyebrow}</p>{/if}
		<h2 id={headId} class="pub-display-2">{block.title}</h2>
	</div>
	<ul class="rows" role="list" bind:this={list}>
		{#each rows as r (r.key)}
			<li data-key={r.key}>
				<span class="label">{r.label}</span>
				<span class="num" aria-hidden="true">{shown[r.key] ?? r.value}</span>
				<span class="sr">{r.value}</span>
			</li>
		{/each}
	</ul>
	{#if block.note}<p class="note">{block.note}</p>{/if}
</section>

<style>
	/* Beside the teams band above (which pads its own foot) it adds no top space of its own. */
	.figures {
		display: grid;
		gap: var(--pub-stack-2);
		padding-block: 0 var(--pub-section);
		scroll-margin-top: var(--pub-anchor);
		min-width: 0;
		color: var(--pub-ink);
	}
	.head {
		display: grid;
		gap: var(--pub-stack-1);
	}
	.eyebrow {
		margin: 0;
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		color: var(--pub-accent);
	}
	h2 {
		margin: 0;
		text-wrap: balance;
	}
	.rows {
		list-style: none;
		margin: 0;
		padding: 0;
		border-top: 1px solid var(--pub-rule);
	}
	.rows li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		column-gap: var(--pub-stack-1);
		padding-block: var(--pub-stack-1);
		border-bottom: 1px solid var(--pub-rule);
	}
	.label {
		padding-bottom: var(--s-3);
		font-size: var(--t-md);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
		color: var(--pub-quiet);
		max-width: 22em;
	}
	.num {
		font-size: clamp(
			4.5rem,
			16vw,
			11rem
		); /* raw-ok: very large numeral, a clamp tied to viewport width, no --pub step */
		font-weight: var(--w-bold);
		line-height: 0.9; /* raw-ok: numerals have no descenders, so the box hugs the digits */
		letter-spacing: var(--track-tight);
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	.note {
		margin: 0;
		max-width: 40em;
		color: var(--pub-quiet);
		line-height: var(--lh-body);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
	@media (min-width: 1024px) {
		.rows li {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		}
	}
</style>
