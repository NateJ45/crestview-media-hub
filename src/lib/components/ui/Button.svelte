<script lang="ts">
	// One button for the whole app. With `href` it renders a link that looks the same.
	// primary: ONE solid button per region (a card, a sheet, a form), the main thing to do.
	// secondary: outlined, the second choice. quiet: plain grey text, the third choice and the
	// actions in rows. danger: removing or giving something up, an outline in red words, never a
	// solid fill. Beside a primary use `secondary` or `quiet`, never a second primary (the calmer
	// hub, DESIGN.md "Buttons").
	// busy: the action is running. A spinner takes the icon's place (or sits in the left
	// padding when there is none), so the width never changes; it is disabled meanwhile and
	// says aria-busy. Reduced motion: a still dot instead of the spin. A submit button whose form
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
	{#if working}<span class="spin" class:pad={!icon} aria-hidden="true"></span>
	{:else if icon}<Icon name={icon} size={18} stroke={2.2} />{/if}
	{#if showBusy && busyLabel}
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
	/* Busy: an 18px ring where the icon goes, or a smaller one centred in the left padding. */
	.btn {
		position: relative;
	}
	.spin {
		flex-shrink: 0;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		border: 2.5px solid color-mix(in srgb, currentColor 25%, transparent);
		border-top-color: currentColor;
		animation: btn-spin 1s linear infinite;
	}
	.spin.pad {
		position: absolute;
		left: calc(var(--s-5) / 2 - 7px); /* raw-ok: half of the spinner size */
		top: calc(50% - 7px); /* raw-ok: half of the spinner size */
		width: 14px;
		height: 14px;
		border-width: 2px;
	}
	.sm .spin.pad {
		left: calc(var(--s-3) / 2 - 5px); /* raw-ok: half of the spinner size */
		top: calc(50% - 5px); /* raw-ok: half of the spinner size */
		width: 10px;
		height: 10px;
		border-width: 1.5px;
	}
	.lg .spin.pad {
		left: calc(var(--s-6) / 2 - 7px); /* raw-ok: half of the spinner size */
	}
	.quiet .spin.pad {
		left: calc(var(--s-4) / 2 - var(--s-1h));
		top: calc(50% - var(--s-1h));
		width: 12px;
		height: 12px;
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
	.btn.busy:disabled {
		opacity: 0.8;
		cursor: progress;
	}
	.btn:disabled {
		opacity: 0.5;
		box-shadow: none;
		cursor: not-allowed;
		transform: none;
	}
</style>
