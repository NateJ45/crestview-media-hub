<script lang="ts">
	// The slides trainer (DESIGN.md "Trainers", "Slides trainer"): the shared trainer header and
	// mode tabs, then Explore, Try it or Check yourself (the Practice drill Screens on cue).
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import SlidesExplore from '#lib/components/slides/SlidesExplore.svelte';
	import SlidesFollow from '#lib/components/slides/SlidesFollow.svelte';
	import TrainerCheck from '#lib/components/trainers/TrainerCheck.svelte';
	import TrainerFixRow from '#lib/components/trainers/TrainerFixRow.svelte';
	import TrainerModes from '#lib/components/trainers/TrainerModes.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { CHECKING_CHIP, modeFrom, trainerById } from '#lib/trainers.js';
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import { page } from '$app/state';

	const trainer = trainerById('slides')!;
	onMount(() => markResume({ kind: 'trainer', trainer: 'slides' }));
	const mode = $derived(modeFrom(page.url.searchParams));
</script>

<Seo title={trainer.title} noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		title={trainer.title}
		lede="Look round a practice slides screen, follow a service and change the words on cue, then check yourself."
		status={page.data.settings.checked.slides ? undefined : CHECKING_CHIP}
	/>
	<TrainerModes {trainer} />
	{#if mode === 'try'}
		<SlidesFollow />
	{:else if mode === 'check'}
		<TrainerCheck {trainer} />
	{:else}
		<SlidesExplore />
	{/if}
	<TrainerFixRow title={trainer.title} />
</div>
