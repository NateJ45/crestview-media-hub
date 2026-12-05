<script lang="ts">
	// The page editor's two halves (DESIGN.md "Page editor"). From 1024px: a rail on the left
	// (the sections list, or the fields of the one being edited) and the preview filling the
	// rest, both as tall as the window so the page itself never scrolls; each scrolls inside.
	// Below 1024px there is room for one at a time: a worded Edit / Preview switch at the top
	// picks which, so a phone edits, then looks, then goes back.
	import type { Snippet } from 'svelte';
	import { Segmented } from '#lib/components/ui/index.js';

	let {
		view = $bindable('edit'),
		rail,
		stage
	}: {
		/** Phones and tablets: which half shows. */
		view?: 'edit' | 'preview';
		rail: Snippet;
		stage: Snippet;
	} = $props();
</script>

<div class="wb" data-view={view}>
	<div class="pick">
		<Segmented
			options={[
				{ value: 'edit', label: 'Edit' },
				{ value: 'preview', label: 'Preview' }
			]}
			bind:value={view}
			name="wb-view"
			legend="Edit or preview"
		/>
	</div>
	<div class="rail">{@render rail()}</div>
	<div class="stage" data-tour="page-preview">{@render stage()}</div>
</div>

<style>
	.wb {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
	.pick {
		display: flex;
		justify-content: center;
	}
	.rail,
	.stage {
		min-width: 0;
	}
	.stage {
		height: 78dvh;
	}
	.wb[data-view='edit'] .stage,
	.wb[data-view='preview'] .rail {
		display: none;
	}
	@media (min-width: 1024px) {
		.wb {
			/* The window, less the sticky top, the page's top gutter and its foot (`.page-wrap`). */
			--wb-h: calc(100dvh - var(--editor-top, 0px) - var(--gutter) - var(--s-8));
			grid-template-columns: clamp(22rem, 30vw, 27rem) minmax(0, 1fr);
			align-items: start;
		}
		.pick {
			display: none;
		}
		.rail,
		.stage,
		.wb[data-view='edit'] .stage,
		.wb[data-view='preview'] .rail {
			display: flex;
			flex-direction: column;
			position: sticky;
			top: calc(var(--editor-top, 0px) + var(--gutter));
			height: var(--wb-h);
		}
	}
</style>
