<script lang="ts">
	// The sign-in screens in the public display style (round 2, after Details Grail and Ando):
	// one quiet navy stage, the same inset panel as the /try closing band, under the corner
	// controls. Left: two step dots (Email, then Code, each with its word), a big title and the
	// line under it. Right: the screen's form. No glow, no picture: the one large field is the
	// thing to look at.
	import type { Snippet } from 'svelte';
	import { lineReveal } from '#lib/components/public/page-motion.js';

	let {
		step,
		title,
		lede,
		children,
		after
	}: {
		step: 1 | 2;
		title: string;
		lede: string;
		children: Snippet;
		/** Quiet lines under the stage's two columns (help, the way back). */
		after?: Snippet;
	} = $props();
	const STEPS = ['Your email', 'The code'] as const;
</script>

<section class="band" aria-labelledby="signin-h">
	<div class="panel">
		<div class="in">
			<div class="words">
				<ol class="dots" aria-label="Signing in, step {step} of 2">
					{#each STEPS as s, i (s)}
						<li class:done={i + 1 < step} aria-current={i + 1 === step ? 'step' : undefined}>
							<span class="dot" aria-hidden="true"></span>{s}
						</li>
					{/each}
				</ol>
				<h1 id="signin-h" class="pub-display-2" use:lineReveal>{title}</h1>
				<p class="lede">{lede}</p>
			</div>
			<div class="form">{@render children()}</div>
			{#if after}<div class="after">{@render after()}</div>{/if}
		</div>
	</div>
</section>

<style>
	.band {
		padding: var(--pub-panel-inset);
	}
	.panel {
		display: flex;
		align-items: center;
		min-height: calc(100svh - 2 * var(--pub-panel-inset));
		padding-block: max(var(--pub-section), calc(var(--topline-h) + var(--s-8)))
			max(var(--pub-section), var(--dock-clear));
		border-radius: 24px;
		background: var(--pub-stage);
		color: var(--pub-on-stage);
	}
	.in {
		display: grid;
		gap: var(--pub-stack-3);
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
	}
	.lede {
		max-width: 30rem;
		font-size: var(--pub-lede);
		line-height: 1.45;
		color: var(--pub-quiet-on-stage);
		text-wrap: pretty;
	}
	.dots {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2) var(--s-5);
		margin: 0 0 var(--s-2);
		padding: 0;
		list-style: none;
		font-size: var(--t-sm);
		font-weight: 600;
		color: var(--pub-quiet-on-stage);
	}
	.dots li {
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		box-shadow: inset 0 0 0 2px currentColor;
		transition: background-color var(--dur-2) var(--ease-out);
	}
	.dots li[aria-current='step'] {
		color: var(--pub-on-stage);
	}
	.dots li[aria-current='step'] .dot,
	.dots li.done .dot {
		background: currentColor;
	}
	.form {
		min-width: 0;
	}
	.after {
		display: grid;
		gap: var(--s-2);
		padding-top: var(--pub-stack-2);
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
		color: var(--pub-quiet-on-stage);
		line-height: 1.5;
	}
	.after :global(a) {
		color: var(--pub-on-stage);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* Shared by the sign-in screens: problems in the status tint pair (they keep their contrast on
	   the navy), and the buttons as the closing band draws them (white, or an outline). */
	.band :global(.si-note) {
		justify-self: start;
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--badbg);
		color: var(--badink);
		font-size: var(--t-sm);
		font-weight: 600;
		line-height: 1.4;
	}
	.band :global(.si-note.good) {
		background: var(--okbg);
		color: var(--ok);
	}
	.band :global(.si-actions) {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.band :global(.si-actions .btn) {
		flex: 1 1 14rem;
	}
	.band :global(.btn.primary) {
		background: var(--pub-on-stage);
		color: var(--pub-stage);
	}
	.band :global(.btn.secondary),
	.band :global(.btn.quiet) {
		background: transparent;
		color: var(--pub-on-stage);
		box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--pub-on-stage) 70%, transparent);
	}
	.band :global(.btn.quiet) {
		box-shadow: none;
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@media (hover: hover) {
		.band :global(.btn.primary:hover) {
			background: color-mix(in srgb, var(--pub-on-stage) 88%, var(--pub-stage));
		}
		.band :global(.btn.secondary:hover),
		.band :global(.btn.quiet:hover) {
			background: color-mix(in srgb, var(--pub-on-stage) 10%, transparent);
		}
	}
	.band :global(.btn:focus-visible) {
		outline: 3px solid var(--pub-on-stage);
		outline-offset: 3px;
	}

	@media (min-width: 640px) {
		.band :global(.si-actions .btn) {
			flex: 0 0 auto;
		}
		.panel {
			border-radius: 36px;
		}
	}
	@media (min-width: 1024px) {
		.in {
			grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
			column-gap: var(--pub-stack-3);
			align-items: start;
		}
		.after {
			grid-column: 1 / -1;
			grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
			column-gap: var(--pub-stack-3);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			transition: none;
		}
	}
</style>
