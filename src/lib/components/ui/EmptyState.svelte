<script lang="ts">
	// What a card or page shows when there is nothing yet: an icon in a soft circle, a
	// plain sentence title, one line of what happens next, and at most one action.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	type IconName = import('svelte').ComponentProps<typeof Icon>['name'];

	let {
		title,
		icon = 'calendar',
		children,
		action
	}: { title: string; icon?: IconName; children?: Snippet; action?: Snippet } = $props();
</script>

<div class="empty">
	<span class="ring" aria-hidden="true"><Icon name={icon} size={28} /></span>
	<p class="title">{title}</p>
	{#if children}<div class="body">{@render children()}</div>{/if}
	{#if action}<div class="action">{@render action()}</div>{/if}
</div>

<style>
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: var(--s-2);
		padding: var(--s-8) var(--s-5);
	}
	.ring {
		width: 64px;
		height: 64px;
		border-radius: var(--r-pill);
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--accbg);
		color: var(--acc);
		margin-bottom: var(--s-2);
	}
	.title {
		font-size: var(--t-md);
		font-weight: 700;
	}
	.body {
		color: var(--ink2);
		max-width: 44ch;
	}
	.action {
		margin-top: var(--s-3);
	}
</style>
