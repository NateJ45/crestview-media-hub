<script lang="ts">
	// The sound desk trainer (DESIGN.md "Trainers", "Sound desk trainer"): the shared trainer
	// header and mode tabs, then Explore (with Rotate in 3D inside it), Try it or Check yourself.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DeskCheck from '#lib/components/desk/DeskCheck.svelte';
	import DeskExplore from '#lib/components/desk/DeskExplore.svelte';
	import DeskTry from '#lib/components/desk/DeskTry.svelte';
	import TrainerFixRow from '#lib/components/trainers/TrainerFixRow.svelte';
	import TrainerModes from '#lib/components/trainers/TrainerModes.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { CHECKING_CHIP, modeFrom, trainerById } from '#lib/trainers.js';
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const trainer = trainerById('desk')!;
	onMount(() => markResume({ kind: 'trainer', trainer: 'desk' }));
	// The address is the mode: a link inside the page (the drill's "worth another look" opens a
	// control in Explore) is a real navigation, so the mode always follows it.
	const mode = $derived(modeFrom(page.url.searchParams));
</script>

<Seo title={trainer.title} noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		title={trainer.title}
		lede="Look round the sound desk one control at a time, try the gain, EQ and fader, then check yourself."
		status={page.data.settings.checked.desk ? undefined : CHECKING_CHIP}
	/>
	<TrainerModes {trainer} />
	{#if mode === 'try'}
		<DeskTry />
	{:else if mode === 'check'}
		<DeskCheck set={data.set} plays={data.plays} />
	{:else}
		{#key page.url.searchParams.get('c')}
			<DeskExplore set={data.set} start={page.url.searchParams.get('c')} />
		{/key}
	{/if}
	<TrainerFixRow title={trainer.title} />
</div>
