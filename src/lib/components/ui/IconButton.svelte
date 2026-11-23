<script lang="ts">
	// A button that is only an icon. `label` is required: it is the accessible name and the
	// tooltip (hover and focus). 32px with a mouse, 44px on touch screens (--icon-btn).
	// Use it for row-level and toolbar actions only; a main action gets a worded Button.
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import Icon from '../Icon.svelte';
	import Tooltip from './Tooltip.svelte';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		icon,
		label,
		href,
		variant = 'quiet',
		...rest
	}: {
		icon: IconName;
		/** What it does, in words: "Edit Sam's Sunday". Required. */
		label: string;
		href?: string;
		variant?: 'quiet' | 'danger';
	} & HTMLButtonAttributes = $props();
</script>

<Tooltip text={label}>
	{#if href}
		<a {href} class="ib {variant}" aria-label={label} {...rest as HTMLAnchorAttributes}>
			<Icon name={icon} size={18} stroke={2.2} />
		</a>
	{:else}
		<button type="button" class="ib {variant}" aria-label={label} {...rest}>
			<Icon name={icon} size={18} stroke={2.2} />
		</button>
	{/if}
</Tooltip>

<style>
	.ib {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: var(--icon-btn);
		height: var(--icon-btn);
		padding: 0;
		border: 0;
		border-radius: var(--r-sm);
		background: transparent;
		color: var(--ink2);
		cursor: pointer;
		transition:
			background-color var(--dur-1) var(--press),
			color var(--dur-1) var(--press),
			transform var(--dur-1) var(--press);
	}
	.ib:hover {
		background: var(--sf2);
		color: var(--ink);
	}
	.ib:active {
		transform: scale(0.94);
	}
	.ib:focus-visible {
		outline: 3px solid var(--acc);
		outline-offset: 1px;
	}
	.danger {
		color: var(--bad);
	}
	.danger:hover {
		background: var(--badbg);
		color: var(--badink);
	}
	.ib:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}
</style>
