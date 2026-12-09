<script lang="ts">
	// Home: the way in is the form itself, not a link to one.
	import type { TryFormBlock } from '#lib/blocks/types.js';
	import TryForm from '#lib/components/public/TryForm.svelte';
	import { reveal } from '#lib/motion.js';

	let { block }: { block: TryFormBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section class="join" id={block.id} aria-labelledby={headId} use:reveal>
	<div class="join-words">
		<h2 id={headId}>{block.title}</h2>
		<p class="join-lede">{block.lede}</p>
		<dl class="facts">
			{#each block.items as f (f.title)}
				<div>
					<dt>{f.title}</dt>
					<dd>{f.text}</dd>
				</div>
			{/each}
		</dl>
	</div>
	<div class="join-form">
		<TryForm idPrefix="{block.id}-try" team={block.team ?? 'all'} />
	</div>
</section>

<style>
	/* ---------- The way in ---------- */
	/* A full-width sky band (light in the light theme), with the form on a white card. */
	.join {
		scroll-margin-top: var(--pub-anchor);
		position: relative;
		isolation: isolate;
		display: grid;
		gap: var(--s-6);
		padding-block: var(--s-8);
	}
	.join::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 calc(50% - 50vw);
		background: var(--skybg);
		border-block: 1px solid color-mix(in srgb, var(--sky) 28%, transparent);
	}
	.join-words {
		display: grid;
		gap: var(--s-4);
		align-content: start;
		min-width: 0;
	}
	.join h2 {
		font-family: var(--sans);
		font-weight: var(--w-bold);
		font-size: var(--t-display);
		line-height: var(--lh-tight);
		letter-spacing: var(--track-tight);
		text-wrap: balance;
	}
	.join-lede {
		max-width: 32rem;
		font-size: var(--t-md);
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.facts {
		display: grid;
		gap: var(--s-4);
		margin: var(--s-2) 0 0;
		max-width: 32rem;
	}
	.facts div {
		padding-left: var(--s-4);
		border-left: 3px solid var(--sky);
	}
	.facts dt {
		font-weight: var(--w-bold);
		color: var(--ink);
	}
	.facts dd {
		margin: var(--s-h) 0 0;
		line-height: var(--lh-body);
		color: var(--ink2);
	}
	.join-form {
		padding: var(--s-4);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-2);
		min-width: 0;
	}
	@media (max-width: 479.98px) {
		.join-form {
			padding: var(--s-3);
		}
	}
	@media (min-width: 1024px) {
		.join {
			grid-template-columns: minmax(0, 1fr) minmax(0, 32rem);
			gap: var(--s-12);
			padding-block: var(--s-12);
			align-items: start;
		}
		.join-form {
			padding: var(--s-6);
		}
	}
</style>
