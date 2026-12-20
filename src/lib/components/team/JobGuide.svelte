<script lang="ts">
	// "How your job works" on This Sunday: one job read like a page, not a dashboard. What the job
	// is, what a Sunday looks like, a short list of tips, then the job's guide in place: its first
	// few blocks always, the rest behind "Read the whole guide" (it opens where it is, nothing
	// snaps). The words are the job's wording and the guide's own; nothing here is typed in the
	// page. Read only: the steps to tick are the checklist's.
	// docs/DESIGN.md "This Sunday: your job first".
	import { serviceName } from '#lib/catalog.js';
	import Icon from '../Icon.svelte';
	import BlockBody from '#lib/editor/BlockBody.svelte';
	import { Button, JobCell, Sketch } from '../ui/index.js';
	import { expand } from '#lib/motion.js';
	import { JOB_SKETCH } from '#lib/sketches.js';
	import type { JobGuide } from '#lib/server/job-guide.js';

	let { guide: g, several = false }: { guide: JobGuide; several?: boolean } = $props();

	const uid = $props.id();
	/** How many of the guide's blocks show before "Read the whole guide". */
	const LEAD_BLOCKS = 3;
	let open = $state(false);
	const lead = $derived(
		g.guide ? { ...g.guide.doc, blocks: g.guide.doc.blocks.slice(0, LEAD_BLOCKS) } : null
	);
	const rest = $derived(
		g.guide && g.guide.doc.blocks.length > LEAD_BLOCKS
			? { ...g.guide.doc, blocks: g.guide.doc.blocks.slice(LEAD_BLOCKS) }
			: null
	);
</script>

<article class="jg" style:--jc="var(--{g.key})" aria-labelledby="jg-{uid}">
	<header class="jg-h">
		{#if JOB_SKETCH[g.key]}<Sketch name={JOB_SKETCH[g.key]} size={112} />{/if}
		<p class="eyebrow">
			<JobCell job={g.key} name={several ? `${g.name}, ${serviceName(g.service)}` : g.name} />
		</p>
		<h2 id="jg-{uid}">How {g.name} works</h2>
	</header>

	<p class="lede">{g.text}</p>

	{#if g.when}
		<h3>On a Sunday</h3>
		<p>{g.when}</p>
	{/if}

	{#if g.tips.length}
		<section class="tips" aria-labelledby="jg-tips-{uid}">
			<h3 id="jg-tips-{uid}"><Icon name="bulb" size={18} stroke={2.3} />Doing it well</h3>
			<ul>
				{#each g.tips as tip (tip)}
					<li>{tip}</li>
				{/each}
			</ul>
		</section>
	{/if}

	{#if g.guide && lead}
		<section class="guide" aria-labelledby="jg-guide-{uid}">
			<div class="guide-h">
				<h3 id="jg-guide-{uid}">{g.guide.title}</h3>
				<span class="meta">Guide, {g.guide.minutes} min read</span>
			</div>
			<div class="body">
				<BlockBody doc={lead} interactive={false} sizes={g.guide.sizes} />
			</div>
			{#if rest && open}
				<div class="body" id="jg-rest-{uid}" transition:expand>
					<BlockBody doc={rest} interactive={false} sizes={g.guide.sizes} />
				</div>
			{/if}
			<div class="more">
				{#if rest}
					<Button
						variant="secondary"
						icon={open ? 'arrow-up' : 'arrow-down'}
						aria-expanded={open}
						aria-controls="jg-rest-{uid}"
						onclick={() => (open = !open)}
					>
						{open ? 'Show less' : 'Read the whole guide'}
					</Button>
				{/if}
				<Button variant="quiet" href="/wiki/{g.guide.slug}" iconEnd="arrow-right">
					Open in Guides
				</Button>
			</div>
		</section>
	{/if}
</article>

<style>
	/* One reading surface: the long-reading size and line height (so Large text enlarges it), a
	   measure, and headings that only say what comes next. */
	.jg {
		display: flow-root;
		min-width: 0;
		padding: var(--s-5) var(--s-4) var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-1);
		font-size: var(--t-read);
		line-height: var(--lh-read);
		overflow-wrap: anywhere;
	}
	@media (min-width: 720px) {
		.jg {
			padding: var(--s-6);
		}
	}
	.jg > :global(*) {
		max-width: 42rem; /* raw-ok: the reading measure, the same 42rem the guides read at */
		margin-inline: auto;
	}
	.jg-h {
		text-align: center;
		--job-w: fit-content; /* the label is centred by its words, not by a list column */
	}
	.eyebrow {
		display: flex;
		justify-content: center;
		margin: 0 0 var(--s-2);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	h2 {
		margin: 0;
		font-size: var(--t-xl);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	h3 {
		display: flex;
		align-items: center;
		gap: var(--s-2);
		margin: var(--s-5) 0 var(--s-1);
		font-size: var(--t-base);
		font-weight: var(--w-bold);
		line-height: var(--lh-head);
	}
	p {
		margin: 0;
	}
	.lede {
		margin-top: var(--s-3);
		color: var(--ink);
	}
	/* The tips: a callout in the job's colour beside its icon and its words. */
	.tips {
		margin-top: var(--s-5);
		padding: var(--s-3) var(--s-4);
		border-inline-start: var(--s-1) solid var(--jc);
		border-radius: var(--r-sm);
		background: var(--sf2);
	}
	.tips h3 {
		margin-top: 0;
	}
	.tips ul {
		display: grid;
		gap: var(--s-2);
		margin: var(--s-2) 0 0;
		padding-inline-start: var(--s-5);
	}
	.guide {
		margin-top: var(--s-6);
		padding-top: var(--s-5);
		border-top: 1px solid var(--ln);
	}
	.guide-h {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--s-1) var(--s-3);
		margin-bottom: var(--s-2);
	}
	.guide-h h3 {
		margin: 0;
		font-size: var(--t-lg);
	}
	.meta {
		color: var(--ink3);
		font-size: var(--t-sm);
		line-height: var(--lh-snug);
	}
	.body {
		min-width: 0;
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-4);
	}
</style>
