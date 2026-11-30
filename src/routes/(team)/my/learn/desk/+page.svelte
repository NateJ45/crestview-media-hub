<script lang="ts">
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DeskExplore from '#lib/components/desk/DeskExplore.svelte';
	import DeskModes from '#lib/components/desk/DeskModes.svelte';
	import DeskTry from '#lib/components/desk/DeskTry.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { deskTrainerChecked } from '#lib/content/desk-controls.js';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let mode = $state(page.url.searchParams.get('mode') === 'try' ? 'try' : 'explore');
</script>

<Seo title="Sound desk" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		title="Sound desk"
		lede="Look round the sound desk one control at a time, then try the gain, EQ and fader for yourself."
		status={deskTrainerChecked ? undefined : 'Being checked against the booth'}
	/>
	<DeskModes bind:mode />
	{#if mode === 'try'}
		<DeskTry />
	{:else}
		<DeskExplore set={data.set} start={page.url.searchParams.get('c')} />
	{/if}
</div>
