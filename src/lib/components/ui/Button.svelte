<script lang="ts">
	// One button for the whole app. With `href` it renders a link that looks the same.
	// primary: one per view, the main thing to do. secondary: outlined. quiet: text-
	// weight actions in rows. danger: removing or giving something up.
	import type { Snippet } from 'svelte';
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '../Icon.svelte';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		variant = 'primary',
		size = 'md',
		full = false,
		href,
		icon,
		iconEnd,
		children,
		...rest
	}: {
		variant?: 'primary' | 'secondary' | 'quiet' | 'danger';
		size?: 'sm' | 'md' | 'lg';
		full?: boolean;
		href?: string;
		icon?: IconName;
		iconEnd?: IconName;
		children: Snippet;
		/** With `href`: save the link's file instead of opening it (a calendar file). */
		download?: HTMLAnchorAttributes['download'];
	} & HTMLButtonAttributes = $props();

	const external = $derived(!!href && /^https?:\/\//.test(href));
</script>

{#snippet inner()}
	{#if icon}<Icon name={icon} size={18} stroke={2.2} />{/if}
	<span>{@render children()}</span>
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
	<button type="button" class="btn {variant} {size}" class:full {...rest}>
		{@render inner()}
	</button>
{/if}

<style>
	.btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		min-height: var(--btn-h);
		padding: 8px var(--s-5);
		border: 0;
		border-radius: var(--r-btn);
		font: inherit;
		font-size: var(--t-base);
		font-weight: 700;
		line-height: 1.25;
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
		padding: 4px var(--s-3);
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
	.primary {
		background: var(--btn);
		color: var(--btnink);
	}
	.primary:hover {
		background: color-mix(in srgb, var(--btn) 88%, var(--ink));
	}
	.secondary {
		background: var(--sf);
		color: var(--acc);
		box-shadow: inset 0 0 0 2px var(--ln2);
	}
	.secondary:hover {
		box-shadow: inset 0 0 0 2px var(--acc);
	}
	.quiet {
		background: transparent;
		color: var(--acc);
		padding-inline: var(--s-4);
	}
	.quiet:hover {
		background: var(--accbg);
	}
	.danger {
		background: var(--badbg);
		color: var(--badink);
		box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--bad) 40%, transparent);
	}
	.btn:disabled {
		opacity: 0.55;
		cursor: not-allowed;
		transform: none;
	}
</style>
