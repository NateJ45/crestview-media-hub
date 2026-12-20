<script lang="ts">
	// One button for the whole app. With `href` it renders a link that looks the same.
	// primary: ONE solid button per region (a card, a sheet, a form), the main thing to do.
	// secondary: outlined, the second choice. quiet: plain grey text, the third choice and the
	// actions in rows. danger: removing or giving something up, an outline in red words, never a
	// solid fill. Beside a primary use `secondary` or `quiet`, never a second primary (the calmer
	// hub, DESIGN.md "Buttons").
	// busy: the action is running. A spinner takes the icon's place. With no icon it takes the middle
	// of the button, with the words beside it where they fit and by itself where they do not (they
	// stay the button's name), so it never touches a label and the width never changes. The button
	// is disabled meanwhile and says aria-busy. Reduced motion: a still dot instead of the spin. A submit button whose form
	// posts without `busyEnhance` shows the same spinner while the post is out (formPending, set by
	// AppShell's watchSubmits), without being disabled.
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '../Icon.svelte';
	import { formPending } from '#lib/forms/pending.svelte.js';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		variant = 'primary',
		size = 'md',
		full = false,
		href,
		icon,
		iconEnd,
		busy = false,
		busyLabel,
		disabled,
		children,
		...rest
	}: {
		variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		full?: boolean;
		href?: string;
		icon?: IconName;
		iconEnd?: IconName;
		/** The action is running: spinner, disabled, aria-busy, same width. */
		busy?: boolean;
		/** After 300ms of `busy` the label becomes this short verb ("Saving"); width stays fixed. */
		busyLabel?: string;
		children: Snippet;
		/** With `href`: save the link's file instead of opening it (a calendar file). */
		download?: HTMLAnchorAttributes['download'];
	} & HTMLButtonAttributes = $props();

	let el = $state<HTMLButtonElement>();
	const working = $derived(busy || (!!el && formPending.has(el)));
	let showBusy = $state(false);
	$effect(() => {
		if (!working || !busyLabel) {
			showBusy = false;
			return;
		}
		const t = setTimeout(() => (showBusy = true), 300);
		return () => clearTimeout(t);
	});

	const external = $derived(!!href && /^https?:\/\//.test(href));
</script>

{#snippet inner()}
	{#if icon}
		{#if working}<span class="spin" aria-hidden="true"></span>
		{:else}<Icon name={icon} size={18} stroke={2.2} />{/if}
	{/if}
	{#if working && !icon}
		<!-- The label keeps the width, unseen; the words that do not fit beside the spinner wrap under
		     the edge of `.over`, where they are still read out. -->
		<span class="hold" aria-hidden="true">{@render children()}</span>
		<span class="over">
			<span class="spin" aria-hidden="true"></span><span class="with">
				{#if showBusy && busyLabel}{busyLabel}{:else}{@render children()}{/if}
			</span>
		</span>
	{:else if showBusy && busyLabel}
		<!-- The real label stays in the layout, unseen, so the width never changes. -->
		<span class="swap">
			<span class="keep" aria-hidden="true">{@render children()}</span><span class="verb">
				{busyLabel}
			</span>
		</span>
	{:else}
		<span>{@render children()}</span>
	{/if}
	{#if iconEnd}<span class="end"><Icon name={iconEnd} size={18} stroke={2.2} /></span>{/if}
{/snippet}

{#if href}
	<a
		{href}
		class="btn {variant} {size}"
		class:full
		target={external ? '_blank' : undefined}
		rel={external ? 'noopener' : undefined}
		{...rest as HTMLAnchorAttributes}
	>
		{@render inner()}
	</a>
{:else}
	<button
		type="button"
		class="btn {variant} {size}"
		class:full
		class:busy={working}
		{...rest}
		bind:this={el}
		disabled={busy || disabled}
		aria-busy={working || undefined}
	>
		{@render inner()}
	</button>
{/if}

<style>
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--btn-h);
		padding: var(--s-2) var(--s-5);
		border: 0;
		border-radius: var(--r-btn);
		font: inherit;
		font-size: var(--t-base);
		font-weight: var(--btn-w);
		line-height: var(--lh-head);
		text-align: center;
		text-decoration: none;
		cursor: pointer;
		transition:
			transform var(--dur-1) var(--press),
			background-color var(--dur-1) var(--press),
			box-shadow var(--dur-1) var(--press);
	}
	.btn:active {
		transform: scale(0.97);
	}
	.btn :global(svg) {
		flex-shrink: 0;
	}
	.end {
		display: inline-flex;
		transition: transform var(--dur-2) var(--ease-out);
	}
	@media (hover: hover) {
		.btn:hover .end {
			transform: translateX(2px);
		}
	}
	.sm {
		min-height: var(--btn-h-sm);
		padding: var(--s-1) var(--s-3);
		font-size: var(--t-sm);
	}
	.lg {
		min-height: var(--btn-h-lg);
		padding-inline: var(--s-6);
		font-size: var(--t-md);
	}
	.full {
		width: 100%;
	}
	.btn:focus-visible {
		outline-offset: 2px;
	}
	.primary {
		background: var(--btn);
		color: var(--btnink);
		box-shadow: none;
	}
	.primary:hover {
		background: color-mix(in srgb, var(--btn) 88%, var(--ink));
	}
	/* The everyday button. In the hub look it is a white key with a hairline edge and ink words,
	   so a column of them (Edit, Edit, Edit) reads as controls, not as a column of blue links;
	   the tokens keep the public look's accent outline. DESIGN.md "Controls". */
	.secondary {
		background: var(--sf);
		color: var(--btn2-ink);
		box-shadow: var(--btn2-ring);
	}
	.secondary:hover {
		background: color-mix(in srgb, var(--sf2) 55%, var(--sf));
		box-shadow: var(--btn2-ring-hover);
	}
	/* Plain words in grey, no fill until hover: the third choice never competes with the one solid
	   button. */
	.quiet {
		background: transparent;
		color: var(--ink2);
		padding-inline: var(--s-4);
	}
	.quiet:hover {
		background: var(--sf2);
		color: var(--ink);
	}
	/* Removing is an outline in red words; the solid fill is for the one main action. */
	.danger {
		background: transparent;
		color: var(--badink);
		box-shadow: inset 0 0 0 var(--ring-w-1) color-mix(in srgb, var(--bad) 45%, transparent);
	}
	.danger:hover {
		background: var(--badbg);
	}
	.btn {
		position: relative;
	}
	/* Busy: an 18px ring where the icon goes, or a 16px one in the middle of a button without. */
	.spin {
		flex-shrink: 0;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 2.5px solid color-mix(in srgb, currentColor 25%, transparent);
		border-top-color: currentColor;
		animation: btn-spin 1s linear infinite;
	}
	.hold {
		visibility: hidden;
	}
	/* One line tall: what does not fit beside the spinner wraps below it and is clipped. */
	.over {
		position: absolute;
		inset-inline: var(--s-2);
		top: 50%;
		height: 1.5em;
		transform: translateY(-50%);
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		column-gap: var(--s-2);
		overflow: hidden;
	}
	.over > * {
		height: 1.5em;
		line-height: 1.5em; /* raw-ok: the same line the box clips to */
		white-space: nowrap;
	}
	.over > .spin {
		width: 16px;
		height: 16px;
		border-width: 2px;
		margin-block: calc((1.5em - 16px) / 2); /* raw-ok: centres the ring in that line */
	}
	@keyframes btn-spin {
		to {
			transform: rotate(1turn);
		}
	}
	/* Reduced motion: a still dot, no spin. */
	@media (prefers-reduced-motion: reduce) {
		.spin {
			border: 0;
			background: radial-gradient(circle, currentColor 0 30%, transparent 33%);
		}
	}
	.swap {
		display: inline-grid;
		justify-items: center;
	}
	.swap > * {
		grid-area: 1 / 1;
	}
	.keep {
		visibility: hidden;
	}
	/* Off or busy, an outlined button keeps its outline, so it is still a button. */
	.btn.busy:disabled {
		opacity: 0.8;
		cursor: progress;
	}
	.btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
		transform: none;
	}
</style>
