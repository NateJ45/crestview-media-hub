<script lang="ts">
	import { startsOn } from '#lib/learn-mark.js';
	import DimRoom from '#lib/components/practice/DimRoom.svelte';
	import DrillFrame from '#lib/components/practice/DrillFrame.svelte';
	import FindFault from '#lib/components/practice/FindFault.svelte';
	import FixTheCut from '#lib/components/practice/FixTheCut.svelte';
	import FrameIt from '#lib/components/practice/FrameIt.svelte';
	import OnCue from '#lib/components/practice/OnCue.svelte';
	import PickDrill from '#lib/components/practice/PickDrill.svelte';
	import ScreensOnCue from '#lib/components/practice/ScreensOnCue.svelte';
	import SignalPath from '#lib/components/practice/SignalPath.svelte';
	import StreamCheck from '#lib/components/practice/StreamCheck.svelte';
	import WhichFirst from '#lib/components/practice/WhichFirst.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { EmptyState, PageHeader } from '#lib/components/ui/index.js';
	import { drillById } from '#lib/practice/drills.js';
	import { flagRound } from '#lib/practice/fix-or-flag.js';
	import { onAirRound } from '#lib/practice/on-air.js';
	import { recapRound } from '#lib/practice/recap-clip.js';
	import { shootRound } from '#lib/practice/shoot-or-skip.js';
	import { traceRound } from '#lib/practice/trace-the-signal.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const drill = $derived(drillById(data.id)!);
</script>

<Seo title="{drill.title}: practice" noindex />

<div class="page-wrap page-col" use:startsOn={{ ref: { kind: 'drill', drill: data.id } }}>
	<PageHeader
		title={drill.title}
		sem="academy"
		lede="{drill.job} warm-up. {drill.skill}"
		back={{ href: '/my/learn/practice', label: 'Practice' }}
	/>

	{#key data.id}
		<DrillFrame {drill} result={data.result} guides={data.guides}>
			{#snippet children({ learn, finish, round, dock, docked })}
				{@const turn = round + (data.result?.plays ?? 0)}
				{#if data.id === 'on-cue'}
					<OnCue {learn} round={turn} {finish} />
				{:else if data.id === 'frame-it'}
					<FrameIt {learn} {finish} />
				{:else if data.id === 'find-the-fault'}
					<FindFault {learn} round={turn} guides={data.guides} {finish} />
				{:else if data.id === 'screens-on-cue'}
					<ScreensOnCue {learn} round={turn} {finish} />
				{:else if data.id === 'signal-path'}
					<SignalPath {learn} round={turn} {finish} />
				{:else if data.id === 'stream-check'}
					<StreamCheck {learn} round={turn} {finish} {dock} {docked} />
				{:else if data.id === 'dim-room'}
					<DimRoom {learn} round={turn} {finish} />
				{:else if data.id === 'fix-the-cut'}
					<FixTheCut {learn} round={turn} {finish} />
				{:else if data.id === 'shoot-or-skip'}
					<PickDrill
						{learn}
						icon="image"
						questions={shootRound(turn * 41 + 9)}
						{finish}
						{dock}
						{docked}
					/>
				{:else if data.id === 'recap-clip'}
					<PickDrill
						{learn}
						icon="video"
						questions={recapRound(turn * 41 + 9)}
						{finish}
						{dock}
						{docked}
					/>
				{:else if data.id === 'on-air'}
					<PickDrill
						{learn}
						icon="live"
						questions={onAirRound(turn * 41 + 9)}
						{finish}
						{dock}
						{docked}
					/>
				{:else if data.id === 'fix-or-flag'}
					<PickDrill
						{learn}
						icon="flag"
						columns="one"
						questions={flagRound(turn * 41 + 9)}
						{finish}
						{dock}
						{docked}
					/>
				{:else if data.id === 'trace-the-signal'}
					{@const questions = traceRound(data.maps, turn * 41 + 9)}
					{#if questions.length}
						<PickDrill {learn} icon="route" {questions} {finish} {dock} {docked} />
					{:else}
						<EmptyState icon="route" title="No booth map to practise on yet">
							A leader draws one under Gear. It needs a few boxes joined by cables.
						</EmptyState>
					{/if}
				{:else}
					<WhichFirst {learn} round={turn} cards={data.cards} {finish} />
				{/if}
			{/snippet}
		</DrillFrame>
	{/key}
</div>
