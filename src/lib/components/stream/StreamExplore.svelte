<script lang="ts">
	// The stream trainer's Explore (DESIGN.md "Stream trainer"): the practice screen and At home,
	// walked one part at a time (`trainers/PartWalk`). A tap on a part picks it. The page mounts it
	// afresh for each set-up.
	import PartWalk from '../trainers/PartWalk.svelte';
	import FarEnd from './FarEnd.svelte';
	import StreamScreen from './StreamScreen.svelte';
	import { REGIONS, type SetupId } from '#lib/content/stream-trainer.js';

	let { setup }: { setup: SetupId } = $props();

	const parts = $derived(REGIONS[setup].map(({ leave, ...r }) => ({ ...r, careful: leave })));
</script>

<PartWalk {parts}>
	{#snippet picture(lit, pick)}
		<div class="stage">
			<StreamScreen
				{setup}
				lit={lit === 'far-end' ? '' : lit}
				{pick}
				program={setup === 'trad' ? 'wide' : 'slides'}
				preview="pulpit"
				sending
			/>
			<FarEnd
				state="live"
				scene={setup === 'trad' ? 'wide' : 'slides'}
				lit={lit === 'far-end'}
				dim={lit !== 'far-end'}
				pick={() => pick('far-end')}
			/>
		</div>
	{/snippet}
</PartWalk>

<style>
	.stage {
		display: grid;
		gap: var(--gutter);
		min-width: 0;
	}
</style>
