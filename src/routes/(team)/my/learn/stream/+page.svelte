<script lang="ts">
	// The stream trainer (DESIGN.md "Stream trainer", README "Stream trainer"): the two set-ups
	// and three parts, Explore, Try it and Check yourself. A closed practice: nothing here
	// touches the real stream, Subsplash, the sidecar or live Sunday mode.
	import { untrack } from 'svelte';
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import StreamCheckIntro from '#lib/components/stream/StreamCheckIntro.svelte';
	import StreamExplore from '#lib/components/stream/StreamExplore.svelte';
	import StreamSetup from '#lib/components/stream/StreamSetup.svelte';
	import StreamTry from '#lib/components/stream/StreamTry.svelte';
	import { Segmented } from '#lib/components/ui/index.js';
	import { streamTrainerChecked, type SetupId } from '#lib/content/stream-trainer.js';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const MODES = [
		{ value: 'explore', label: 'Explore' },
		{ value: 'try', label: 'Try it' },
		{ value: 'check', label: 'Check yourself' }
	];
	const startMode = page.url.searchParams.get('mode');
	let mode = $state(startMode === 'try' || startMode === 'check' ? startMode : 'explore');
	let setup = $state<SetupId>(untrack(() => data.setup));

	function keep() {
		const url = new URL(page.url.href);
		if (setup === 'trad') url.searchParams.delete('s');
		else url.searchParams.set('s', setup);
		if (mode === 'explore') url.searchParams.delete('mode');
		else url.searchParams.set('mode', mode);
		replaceState(url, {});
	}
</script>

<Seo title="Stream" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		title="Stream"
		lede="Practise going live, keeping an eye on the stream and choosing shots, on a practice screen that touches nothing real."
		status={streamTrainerChecked ? undefined : 'Being checked against the booth'}
	/>
	<StreamSetup bind:setup onchange={keep} />
	<Segmented
		name="stream-mode"
		legend="How to use the stream trainer"
		options={MODES}
		bind:value={mode}
		onchange={keep}
	/>
	{#key setup}
		{#if mode === 'try'}
			<StreamTry {setup} start={page.url.searchParams.get('part')} />
		{:else if mode === 'check'}
			<StreamCheckIntro />
		{:else}
			<StreamExplore {setup} />
		{/if}
	{/key}
</div>
