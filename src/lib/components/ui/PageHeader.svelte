<script lang="ts">
	// The top of every page: optional back link, serif title, a lede, a row of meta
	// (badges, dates) and actions on the right from 1024px. One h1 per page.
	import type { Snippet } from 'svelte';
	import Icon from '../Icon.svelte';

	let {
		title,
		lede,
		back,
		meta,
		actions
	}: {
		title: string;
		lede?: string;
		back?: { href: string; label: string };
		meta?: Snippet;
		actions?: Snippet;
	} = $props();
</script>

<header class="ph">
	{#if back}
		<a class="back" href={back.href}>
			<span class="flip"><Icon name="arrow-right" size={20} /></span>{back.label}
		</a>
	{/if}
	<div class="row">
		<div class="text">
			<h1>{title}</h1>
			{#if lede}<p class="lede">{lede}</p>{/if}
			{#if meta}<div class="meta">{@render meta()}</div>{/if}
		</div>
		{#if actions}<div class="actions">{@render actions()}</div>{/if}
	</div>
</header>

<style>
	.ph {
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
		padding-bottom: var(--s-2);
	}
	.back {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		gap: var(--s-2);
		min-height: var(--tap);
		font-size: var(--t-sm);
		font-weight: 600;
		text-decoration: none;
		color: var(--ink2);
	}
	.back:hover {
		color: var(--acc);
	}
	.flip {
		display: inline-flex;
		transform: scaleX(-1);
	}
	.row {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
	}
	.text {
		display: flex;
		flex-direction: column;
		gap: var(--s-2);
		min-width: 0;
	}
	h1 {
		font-family: var(--serif);
		font-weight: 600;
		font-size: var(--t-2xl);
		line-height: 1.15;
		letter-spacing: -0.01em;
		color: var(--ink);
	}
	.lede {
		font-size: var(--t-md);
		line-height: 1.45;
		color: var(--ink2);
		max-width: 62ch;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-1);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	@media (min-width: 1024px) {
		.row {
			flex-direction: row;
			align-items: flex-end;
			justify-content: space-between;
		}
		.actions {
			flex-shrink: 0;
		}
	}
</style>
