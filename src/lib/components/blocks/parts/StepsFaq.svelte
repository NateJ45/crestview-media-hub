<script lang="ts">
	// Questions and answers as ruled rows (native details, so keyboard and screen readers work
	// with no script). From 1024px the heading sits left and the rows right. Each step's title
	// is the question and its words the answer. Opens in 200ms; reduced motion: instantly.
	import type { StepsBlock } from '#lib/blocks/types.js';
	import { SectionHeader } from '#lib/components/ui/index.js';

	let { block }: { block: StepsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section class="faq" aria-labelledby={headId}>
	<SectionHeader display id={headId} title={block.title ?? 'Questions'} />
	<div class="rows">
		{#each block.items as q (q.title)}
			<details>
				<summary>
					<span class="q">{q.title}</span>
					<span class="mark" aria-hidden="true"></span>
				</summary>
				<p class="a">{q.text}</p>
			</details>
		{/each}
	</div>
</section>

<style>
	.faq {
		display: grid;
		gap: var(--s-6);
		align-items: start;
	}
	.rows {
		border-bottom: 1px solid var(--ln);
	}
	details {
		border-top: 1px solid var(--ln);
	}
	summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-4);
		min-height: 3.5rem;
		padding-block: var(--s-4);
		cursor: pointer;
		list-style: none;
		font-weight: 700;
		font-size: var(--t-md);
		line-height: 1.3;
		color: var(--ink);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
		border-radius: var(--r-sm);
	}
	.mark {
		position: relative;
		flex: none;
		width: 18px;
		height: 18px;
	}
	.mark::before,
	.mark::after {
		content: '';
		position: absolute;
		inset: 8px 0 auto;
		height: 2px;
		border-radius: 2px;
		background: var(--ink2);
		transition: transform var(--dur-2) var(--ease-out);
	}
	.mark::after {
		transform: rotate(90deg);
	}
	details[open] .mark::after {
		transform: rotate(0deg);
	}
	.a {
		margin: 0;
		padding: 0 0 var(--s-5);
		max-width: 40rem;
		font-size: var(--t-base);
		line-height: 1.55;
		color: var(--ink2);
	}
	@supports (interpolate-size: allow-keywords) {
		details::details-content {
			block-size: 0;
			overflow: clip;
			transition:
				block-size var(--dur-2) var(--ease-out),
				content-visibility var(--dur-2) allow-discrete;
		}
		details[open]::details-content {
			block-size: auto;
		}
		.faq {
			interpolate-size: allow-keywords;
		}
	}
	@media (min-width: 1024px) {
		.faq {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.4fr);
			gap: var(--s-12);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		details::details-content,
		.mark::before,
		.mark::after {
			transition: none;
		}
	}
</style>
