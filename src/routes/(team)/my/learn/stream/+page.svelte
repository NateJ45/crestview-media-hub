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
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import TrainerCheck from '#lib/components/trainers/TrainerCheck.svelte';
	import TrainerFixRow from '#lib/components/trainers/TrainerFixRow.svelte';
	import TrainerModes from '#lib/components/trainers/TrainerModes.svelte';
	import { CHECKING_CHIP, modeFrom, trainerById } from '#lib/trainers.js';
	import { isSetupId, type SetupId } from '#lib/content/stream-trainer.js';
	import { startsOn } from '#lib/learn-mark.js';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';

	const trainer = trainerById('stream')!;
	const mode = $derived(modeFrom(page.url.searchParams));
	let setup = $state<SetupId>(
		isSetupId(page.url.searchParams.get('s')) ? (page.url.searchParams.get('s') as SetupId) : 'trad'
	);

	// Try it's part lives here, beside the set-up switch: one Sheet on a phone, one row from 640px.
	const first = page.url.searchParams.get('part');
	let tryPart = $state(first === 'watch' || first === 'shots' ? first : 'live');
	const parts = $derived([
		{ value: 'live', label: 'Going live' },
		{ value: 'watch', label: 'Watching it' },
		...(setup === 'trad' ? [{ value: 'shots', label: 'Camera shots' }] : [])
	]);
	$effect.pre(() => {
		if (setup !== 'trad' && tryPart === 'shots') tryPart = 'live';
	});

	// The set-up lives in `?s=` (Traditional has none), so the mode tabs keep it.
	function keep() {
		const url = new URL(page.url.href);
		if (setup === 'trad') url.searchParams.delete('s');
		else url.searchParams.set('s', setup);
		replaceState(url, {});
	}
</script>

<Seo title={trainer.title} noindex />

{#snippet tryParts()}
	<Segmented name="stream-try" legend="Which part to try" options={parts} bind:value={tryPart} />
{/snippet}

<div
	class="page-wrap page-col"
	use:startsOn={{ ref: { kind: 'trainer', trainer: 'stream' }, when: mode !== 'explore' }}
>
	<AcademyHeader
		title={trainer.title}
		lede="Look round the stream screen, go live, then check yourself."
		deep
		status={page.data.settings.checked.stream ? undefined : CHECKING_CHIP}
	/>
	<TrainerModes {trainer} />
	{#if mode === 'check'}
		<TrainerCheck {trainer} note="It covers both set-ups." />
	{:else}
		<StreamSetup
			bind:setup
			onchange={keep}
			extra={mode === 'try' ? tryParts : undefined}
			active={mode === 'try' && tryPart !== 'live' ? 1 : 0}
		/>
		{#key setup}
			{#if mode === 'try'}
				<StreamTry {setup} part={tryPart} />
			{:else}
				<StreamExplore {setup} />
			{/if}
		{/key}
	{/if}
	<TrainerFixRow title={trainer.title} />
</div>
