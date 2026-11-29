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
		<TryForm idPrefix="{block.id}-try" />
	</div>
</section>

<style>
	/* ---------- The way in ---------- */
	.join {
		scroll-margin-top: var(--sticky-top);
		display: grid;
		gap: var(--s-6);
		padding: var(--s-6) var(--s-5);
		border-radius: var(--r-xl);
		background: var(--skybg);
		box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--sky) 28%, transparent);
	}
	.join-words {
		display: grid;
		gap: var(--s-4);
		align-content: start;
		min-width: 0;
	}
	.join h2 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: clamp(32px, 3.4vw, 52px);
		line-height: 1.08;
		letter-spacing: -0.01em;
		text-wrap: balance;
	}
	.join-lede {
		max-width: 32rem;
		font-size: var(--t-md);
		line-height: 1.45;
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
		font-weight: 700;
		color: var(--ink);
	}
	.facts dd {
		margin: 2px 0 0;
		line-height: 1.5;
		color: var(--ink2);
	}
	.join-form {
		padding: var(--s-5);
		border-radius: var(--r-lg);
		background: var(--sf);
		box-shadow: var(--e-2);
		min-width: 0;
	}
	@media (min-width: 1024px) {
		.join {
			grid-template-columns: minmax(0, 1fr) minmax(0, 30rem);
			gap: var(--s-12);
			padding: var(--s-12);
		}
		.join-form {
			padding: var(--s-8);
		}
	}
</style>
