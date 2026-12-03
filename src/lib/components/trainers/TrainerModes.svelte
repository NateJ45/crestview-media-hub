<script lang="ts">
	// The one mode switch of every trainer (DESIGN.md "Trainers"): Explore, Try it, Check
	// yourself, in that order, as ui/Tabs links that keep `?mode=` in the address (Explore has
	// none) and the page's own parameters. Views of one page: the scroll place stays.
	import { page } from '$app/state';
	import { Tabs } from '#lib/components/ui/index.js';
	import { modeFrom, modeHrefs, type Trainer } from '#lib/trainers.js';

	let { trainer }: { trainer: Pick<Trainer, 'title'> } = $props();

	const items = $derived(modeHrefs(page.url));
	const current = $derived(items.find((i) => i.id === modeFrom(page.url.searchParams))!.href);
</script>

<div class="modes" data-tour="trainer-modes">
	<Tabs
		{items}
		{current}
		stay
		phone="chips"
		label="Ways to use the {trainer.title.toLowerCase()} trainer"
	/>
</div>

<style>
	.modes {
		min-width: 0;
	}
</style>
