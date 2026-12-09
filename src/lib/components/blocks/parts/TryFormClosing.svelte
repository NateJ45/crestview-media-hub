<script lang="ts">
	// The closing panel: the page's last big thing is the invitation. One wide rounded navy panel
	// inset from the page edges, with the heading and one reassuring line, and the form as two
	// numbered steps (TryForm layout "closing"). The section keeps the `pub-closing-band` marker
	// (the Dock hides while a field inside has focus); the panel settles as it comes into view.
	import { page } from '$app/state';
	import type { LiveData, TryFormBlock } from '#lib/blocks/types.js';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { lineReveal } from '#lib/components/public/page-motion.js';
	import { panelSettle } from '#lib/components/public/panel-settle.js';

	type Choice = import('svelte').ComponentProps<typeof TryForm>['job'];

	let {
		block,
		form,
		job,
		shadowSunday = null
	}: {
		block: TryFormBlock;
		form?: LiveData['form'];
		job?: LiveData['job'];
		shadowSunday?: LiveData['shadowSunday'];
	} = $props();
	const headId = $derived(`${block.id}-h`);
	// On /try this is the page, so its heading is the h1.
	const level = $derived(page.url.pathname === '/try' ? 'h1' : 'h2');
	// The block's facts (what it is, the time it asks, how to start; on /try, what happens next):
	// a quiet ruled list under the words from 1024px, so the column beside the form is never an
	// empty slab, and after the form on a phone, where the form comes first.
	const facts = $derived(block.items.filter((f) => f.title.trim() && f.text.trim()).slice(0, 3));
</script>

<section class="band pub-closing-band" id={block.id} aria-labelledby={headId}>
	<div class="panel" use:panelSettle>
		<div class="in">
			<div class="words">
				<svelte:element this={level} id={headId} class="pub-display-2" use:lineReveal>
					{block.title}
				</svelte:element>
				<p class="lede">{block.lede}</p>
			</div>
			<div class="form">
				<TryForm
					layout="closing"
					idPrefix="{block.id}-try"
					values={form?.values}
					errors={form?.errors}
					problem={form?.problem ?? null}
					job={job as Choice}
					sunday={shadowSunday}
					team={block.team === 'worship' ? 'worship' : 'media'}
				/>
			</div>
			{#if facts.length}
				<dl class="facts">
					{#each facts as f (f.title)}
						<div>
							<dt>{f.title}</dt>
							<dd>{f.text}</dd>
						</div>
					{/each}
				</dl>
			{/if}
		</div>
	</div>
</section>

<style>
	.band {
		padding-inline: var(--pub-panel-inset);
		padding-bottom: var(--pub-panel-inset);
		scroll-margin-top: var(--pub-anchor);
	}
	/* /try: the panel is the page and starts below the corner controls (PublicShell sets the
	   first block's top padding). */
	.panel {
		display: flex;
		align-items: center;
		min-height: calc(100svh - 2 * var(--pub-panel-inset));
		padding-block: var(--pub-section) max(var(--pub-section), var(--dock-clear));
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
		transition: background-color var(--dur-2) var(--press);
	}
	/* A touch lighter while a pointer is over it or a field inside has focus. */
	@media (hover: hover) {
		.panel:hover {
			background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
		}
	}
	.panel:focus-within {
		background: color-mix(in srgb, var(--pub-stage) 93%, var(--pub-on-stage));
	}
	.in {
		display: grid;
		gap: var(--pub-stack-2);
		width: 100%;
		max-width: var(--pub-max);
		margin-inline: auto;
		padding-inline: var(--pub-panel-pad);
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--pub-stack-1);
		align-content: start;
		min-width: 0;
	}
	h2 {
		color: var(--pub-on-stage);
		overflow-wrap: break-word;
	}
	.lede {
		max-width: 32rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	.form {
		min-width: 0;
	}
	.facts {
		display: grid;
		margin: 0;
		max-width: 32rem;
		min-width: 0;
		font-size: var(--t-base);
	}
	.facts div {
		display: grid;
		gap: var(--s-1);
		padding-block: var(--s-4);
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
	}
	.facts dt {
		font-weight: var(--w-semi);
		color: var(--pub-on-stage);
	}
	.facts dd {
		margin: 0;
		line-height: var(--lh-body);
		color: var(--pub-quiet-on-stage);
	}
	@media (min-width: 1024px) {
		.panel {
			min-height: 90vh;
		}
		.in {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
			grid-template-rows: auto 1fr;
			column-gap: var(--pub-stack-3);
			align-items: start;
		}
		.words {
			grid-column: 1;
			grid-row: 1;
		}
		.form {
			grid-column: 2;
			grid-row: 1 / span 2;
		}
		.facts {
			grid-column: 1;
			grid-row: 2;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.panel {
			transition: none;
		}
	}
</style>
