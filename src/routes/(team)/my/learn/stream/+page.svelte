<script lang="ts">
	// The stream trainer (DESIGN.md "Trainers", "Stream trainer"): the shared trainer header and
	// mode tabs, then the set-up switch and Explore, Try it or Check yourself (the Practice drill
	// Stream check). A closed practice: nothing here touches the real stream, Subsplash, the
	// sidecar or live Sunday mode.
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import StreamExplore from '#lib/components/stream/StreamExplore.svelte';
	import StreamSetup from '#lib/components/stream/StreamSetup.svelte';
	import StreamTry from '#lib/components/stream/StreamTry.svelte';
	import TrainerCheck from '#lib/components/trainers/TrainerCheck.svelte';
	import TrainerFixRow from '#lib/components/trainers/TrainerFixRow.svelte';
	import TrainerModes from '#lib/components/trainers/TrainerModes.svelte';
	import { CHECKING_CHIP, modeFrom, trainerById } from '#lib/trainers.js';
	import { isSetupId, type SetupId } from '#lib/content/stream-trainer.js';
	import { onMount } from 'svelte';
	import { markResume } from '#lib/learn-mark.js';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';

	const trainer = trainerById('stream')!;
	onMount(() => markResume({ kind: 'trainer', trainer: 'stream' }));
	const mode = $derived(modeFrom(page.url.searchParams));
	let setup = $state<SetupId>(
		isSetupId(page.url.searchParams.get('s')) ? (page.url.searchParams.get('s') as SetupId) : 'trad'
	);

	// The set-up lives in `?s=` (Traditional has none), so the mode tabs keep it.
	function keep() {
		const url = new URL(page.url.href);
		if (setup === 'trad') url.searchParams.delete('s');
		else url.searchParams.set('s', setup);
		replaceState(url, {});
	}
</script>

<Seo title={trainer.title} noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		title={trainer.title}
		lede="Look round a practice stream screen, go live, keep an eye on the stream and choose shots, then check yourself."
		status={page.data.settings.checked.stream ? undefined : CHECKING_CHIP}
	/>
	<TrainerModes {trainer} />
	{#if mode === 'check'}
		<TrainerCheck {trainer} note="It covers both set-ups." />
	{:else}
		<StreamSetup bind:setup onchange={keep} />
		{#key setup}
			{#if mode === 'try'}
				<StreamTry {setup} start={page.url.searchParams.get('part')} />
			{:else}
				<StreamExplore {setup} />
			{/if}
		{/key}
	{/if}
	<TrainerFixRow title={trainer.title} />
</div>
