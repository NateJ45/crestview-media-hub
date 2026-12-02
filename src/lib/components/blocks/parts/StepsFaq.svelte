<script lang="ts">
	// Questions and answers as quiet rows (native details, so keyboard and screen readers work
	// with no script). From 1024px the heading sits left and stays put while the rows scroll
	// past on the right. One row open at a time (the `name` group; browsers without it allow
	// several). The open row gets a soft tint; its plus turns into a cross and the answer grows
	// in height where the browser supports it (instantly elsewhere and under reduced motion).
	// The note (optional) sits under the heading, so the left column carries a way to ask.
	import type { StepsBlock } from '#lib/blocks/types.js';
	import InlineText from '../InlineText.svelte';

	let { block }: { block: StepsBlock } = $props();
	const headId = $derived(`${block.id}-h`);
</script>

<section class="faq" id={block.id} aria-labelledby={headId}>
	<div class="lead">
		<h2 id={headId} class="pub-display-2">{block.title ?? 'Questions'}</h2>
		{#if block.note}<p class="note"><InlineText text={block.note} /></p>{/if}
	</div>
	<div class="rows">
		{#each block.items as q (q.title)}
			<details name="{block.id}-q">
				<summary>
					<span class="q pub-title">{q.title}</span>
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
		gap: var(--pub-stack-2);
		align-items: start;
		min-width: 0;
		interpolate-size: allow-keywords;
	}
	h2 {
		color: var(--pub-ink);
		overflow-wrap: break-word;
	}
	.lead {
		display: grid;
		gap: var(--pub-stack-1);
		min-width: 0;
	}
	.note {
		margin: 0;
		max-width: 26rem;
		font-size: var(--pub-lede);
		line-height: 1.45;
		letter-spacing: -0.01em;
		text-wrap: pretty;
		color: var(--pub-quiet);
	}
	.rows {
		display: grid;
		min-width: 0;
		position: relative;
	}
	/* Straight 1px separators drawn by pseudo-elements, so a rounded row never curves them. */
	.rows::after,
	details::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: 1px;
		background: var(--pub-rule);
		pointer-events: none;
	}
	.rows::after {
		inset: auto 0 0;
	}
	details {
		position: relative;
		border-radius: var(--r-xl);
		padding-inline: var(--s-4);
		transition: background-color var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		details:not([open]):hover {
			background: color-mix(in srgb, var(--pub-tint) 55%, transparent);
		}
	}
	details:not([open]):has(summary:focus-visible) {
		background: color-mix(in srgb, var(--pub-tint) 55%, transparent);
	}
	/* The open row is a soft tinted panel: the lines above and below it step aside. */
	details[open] {
		background: var(--pub-tint);
	}
	details[open]::before,
	details[open] + details::before,
	.rows:has(> details:last-child[open])::after {
		opacity: 0;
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
		color: var(--pub-ink);
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary:focus-visible {
		outline: 3px solid var(--focus, var(--acc));
		outline-offset: 2px;
		border-radius: var(--r-md);
	}
	.q {
		min-width: 0;
		overflow-wrap: break-word;
	}
	.mark {
		position: relative;
		flex: none;
		width: 20px;
		height: 20px;
		transition: transform var(--dur-3) var(--ease-out);
	}
	.mark::before,
	.mark::after {
		content: '';
		position: absolute;
		inset: 9px 0 auto;
		height: 2px;
		border-radius: 2px;
		background: var(--pub-ink);
	}
	.mark::after {
		transform: rotate(90deg);
	}
	details[open] .mark {
		transform: rotate(45deg);
	}
	.a {
		margin: 0;
		padding: 0 var(--s-8) var(--s-5) 0;
		max-width: 40rem;
		line-height: 1.55;
		letter-spacing: -0.01em;
		text-wrap: pretty;
		color: var(--pub-ink);
	}
	@supports (interpolate-size: allow-keywords) {
		details::details-content {
			block-size: 0;
			overflow: clip;
			transition:
				block-size var(--dur-3) var(--ease-out),
				content-visibility var(--dur-3) allow-discrete;
		}
		details[open]::details-content {
			block-size: auto;
		}
	}
	@media (hover: hover) {
		details:not([open]) summary:hover .mark {
			transform: rotate(90deg);
		}
	}
	@media (min-width: 1024px) {
		.faq {
			grid-template-columns: minmax(0, 1fr) minmax(0, 1.5fr);
			gap: var(--pub-stack-3);
		}
		.lead {
			position: sticky;
			top: calc(var(--sticky-top, 0px) + var(--s-8));
		}
	}
	@media (prefers-reduced-motion: reduce) {
		details,
		details::details-content,
		.mark {
			transition: none;
		}
		details:not([open]) summary:hover .mark {
			transform: none;
		}
	}
</style>
