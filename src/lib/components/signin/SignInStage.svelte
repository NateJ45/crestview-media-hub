<script lang="ts">
	// The sign-in screens in the public display style (round 2, after Details Grail and Ando):
	// one quiet navy stage, the same inset panel as the /try closing band, starting just below the
	// corner controls (which stay ink on the page colour). One centred column (polish pass,
	// 2026-12-05): two step dots (Email, then Code, each with its word), the title and the line
	// under it, the screen's form, then the quiet help. No glow, no picture, nothing beside the
	// field: the one thing to do is the thing to look at. All of it fits the first screen of a small
	// laptop (1280 by 720) and the field and its button that of a small phone (2027-01-01). Signing
	// out is the same stage without the steps (2027-01-02).
	import type { Snippet } from 'svelte';
	import { lineReveal } from '#lib/components/public/page-motion.js';

	let {
		step,
		title,
		lede,
		children,
		after
	}: {
		/** Which of the two sign-in steps this is; signing out has none. */
		step?: 1 | 2;
		title: string;
		lede: string;
		children: Snippet;
		/** Quiet lines under the stage's two columns (help, the way back). */
		after?: Snippet;
	} = $props();
	const STEPS = ['Your email', 'The code'] as const;
</script>

<section class="band pub-on-stage" aria-labelledby="signin-h">
	<div class="panel">
		<div class="in">
			<div class="words">
				{#if step}
					<ol class="dots" aria-label="Signing in, step {step} of 2">
						{#each STEPS as s, i (s)}
							<li class:done={i + 1 < step} aria-current={i + 1 === step ? 'step' : undefined}>
								<span class="dot" aria-hidden="true"></span>{s}
							</li>
						{/each}
					</ol>
				{/if}
				<h1 id="signin-h" class="pub-display-2" use:lineReveal>{title}</h1>
				<p class="lede">{lede}</p>
			</div>
			<div class="form">{@render children()}</div>
			{#if after}<div class="after">{@render after()}</div>{/if}
		</div>
	</div>
</section>

<style>
	/* The panel starts under the corner controls, so they stay on the page colour (ink corners). */
	.band {
		padding: var(--topline-h) var(--pub-panel-inset) var(--pub-panel-inset);
	}
	.panel {
		display: flex;
		align-items: center;
		min-height: calc(100svh - var(--topline-h) - var(--pub-panel-inset));
		padding-block: clamp(var(--s-10), 7.5svh, var(--pub-section));
		border-radius: var(--r-xl);
		background: var(--pub-stage);
		color: var(--pub-on-stage);
	}
	/* One focused column at every width (2026-12-05 polish pass, after the sign-in screens of
	   Pi, v0, Subframe and incident.io on Mobbin): the step, the title, the one field, the
	   action, then the quiet help, in reading order. Nothing sits beside the field to look at. */
	.in {
		display: grid;
		gap: clamp(var(--s-6), 4svh, var(--s-8));
		width: 100%;
		max-width: calc(34rem + 2 * var(--pub-panel-pad));
		margin-inline: auto;
		padding-inline: var(--pub-panel-pad);
		min-width: 0;
	}
	.words {
		display: grid;
		gap: var(--s-3);
		align-content: start;
	}
	/* One task, so the title names the page and leaves the room to the field. */
	.words h1 {
		font-size: var(--t-display);
	}
	.lede {
		max-width: 30rem;
		font-size: var(--pub-lede);
		line-height: var(--lh-body);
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
		font-weight: var(--w-semi);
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
		box-shadow: inset 0 0 0 var(--ring-w-2) currentColor;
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
		padding-top: var(--s-5);
		border-top: 1px solid color-mix(in srgb, var(--pub-on-stage) 18%, transparent);
		color: var(--pub-quiet-on-stage);
		font-size: var(--t-base);
		line-height: var(--lh-body);
	}
	.after :global(p) {
		margin: 0;
	}
	.after :global(a) {
		color: var(--pub-on-stage);
		text-decoration: underline;
		text-underline-offset: 3px;
	}

	/* Shared by the sign-in screens: problems in the status tint pair (they keep their contrast on
	   the navy), and the buttons in a row (their colours come from .pub-on-stage in app.css). */
	.band :global(.si-note) {
		justify-self: start;
		margin: 0;
		padding: var(--s-2) var(--s-3);
		border-radius: var(--r-sm);
		background: var(--badbg);
		color: var(--badink);
		font-size: var(--t-sm);
		font-weight: var(--w-semi);
		line-height: var(--lh-body);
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
	/* The actions are the column's full width, the main one first: one clear thing to press. */
	.band :global(.si-actions .btn) {
		flex: 1 1 100%;
		justify-content: center;
	}
	/* A button this device may not have: unseen until it is known, its room kept, so nothing under a
	   thumb moves when it arrives (2027-01-02). */
	.band :global(.si-later) {
		flex: 1 1 100%;
	}
	.band :global(.si-later:not(.here)) {
		visibility: hidden;
	}
	/* The code boxes end where the buttons under them do. */
	.band :global(.code) {
		max-width: none;
	}
	/* No step or line ends on one word of its own. */
	.band :global(:is(p, li)) {
		text-wrap: pretty;
	}
	/* The other way in, under the buttons: a link by the look of it, like the help's. */
	.band :global(.form > .quiet) {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			transition: none;
		}
	}
</style>
