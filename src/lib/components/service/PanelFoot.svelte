<script lang="ts">
	// The row of buttons at the foot of the side panel (DESIGN.md "The panel"). A form in the panel
	// puts its save here, so it is in sight however long the form is. The panel draws it under the
	// part that scrolls, so nothing a person tabs to is ever behind it. There it is outside the
	// form's own element: a submit button names its form (`form="id"`), and Enter still finds it.
	// In another sheet, which has a foot of its own, it is drawn where it stands.
	import { getContext, onDestroy, type Snippet } from 'svelte';
	import { IN_PANEL, servicePanel } from './service-panel.svelte.js';

	let {
		note = '',
		children
	}: {
		/** One quiet line over the buttons: what pressing them will do. */
		note?: string;
		children: Snippet;
	} = $props();

	const pinned = getContext<boolean | undefined>(IN_PANEL) ?? false;
	const me = Symbol();
	$effect.pre(() => {
		if (!pinned) return;
		servicePanel.footOf = me;
		servicePanel.foot = { note, row: children };
	});
	onDestroy(() => {
		if (servicePanel.footOf === me) servicePanel.foot = null;
	});
</script>

{#if !pinned}
	<div class="foot">
		{#if note}<p>{note}</p>{/if}
		{@render children()}
	</div>
{/if}

<style>
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-3);
	}
	p {
		flex: 1 0 100%;
		margin: 0;
		color: var(--ink2);
		font-size: var(--t-sm);
	}
</style>
