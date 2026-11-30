<script lang="ts">
	import DrillFrame from '#lib/components/practice/DrillFrame.svelte';
	import FindFault from '#lib/components/practice/FindFault.svelte';
	import FrameIt from '#lib/components/practice/FrameIt.svelte';
	import OnCue from '#lib/components/practice/OnCue.svelte';
	import ScreensOnCue from '#lib/components/practice/ScreensOnCue.svelte';
	import SignalPath from '#lib/components/practice/SignalPath.svelte';
	import StreamCheck from '#lib/components/practice/StreamCheck.svelte';
	import WhichFirst from '#lib/components/practice/WhichFirst.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { PageHeader } from '#lib/components/ui/index.js';
	import { drillById } from '#lib/practice/drills.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const drill = $derived(drillById(data.id)!);
</script>

<Seo title="{drill.title}: practice" noindex />

<div class="page-wrap page-col">
	<PageHeader
		title={drill.title}
		sem="academy"
		lede="{drill.job} warm-up. {drill.skill}"
		back={{ href: '/my/learn/practice', label: 'Practice' }}
	/>

	{#key data.id}
		<DrillFrame {drill} result={data.result} guides={data.guides}>
			{#snippet children({ learn, finish, round })}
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
					<StreamCheck {learn} round={turn} {finish} />
				{:else}
					<WhichFirst {learn} round={turn} cards={data.cards} {finish} />
				{/if}
			{/snippet}
		</DrillFrame>
	{/key}
</div>
