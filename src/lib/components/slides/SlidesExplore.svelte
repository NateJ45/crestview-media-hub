<script lang="ts">
	// The slides trainer, Explore (DESIGN.md "Slides trainer"): the practice screen walked one part
	// at a time (`trainers/PartWalk`): its plain name, what it does, when you use it on a Sunday
	// and, where honest, when to leave it alone. The screen itself keeps working, so a learner can
	// press things.
	import PartWalk from '../trainers/PartWalk.svelte';
	import SlidesScreen from './SlidesScreen.svelte';
	import { EXPLORE_PARTS, FOLLOW_PARTS } from '#lib/content/slides-trainer.js';
	import { startScreen, act } from '#lib/slides.js';

	// Open with the first song's verse live, so every region has something to show.
	let screen = $state(act(startScreen(FOLLOW_PARTS[0]), { type: 'pick', item: 2, slide: 0 }));
</script>

<PartWalk parts={EXPLORE_PARTS}>
	{#snippet picture(lit)}
		<SlidesScreen bind:screen {lit} />
	{/snippet}
</PartWalk>
