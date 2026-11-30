<script lang="ts">
	import AcademyHeader from '#lib/components/academy/AcademyHeader.svelte';
	import DeskCheck from '#lib/components/desk/DeskCheck.svelte';
	import DeskExplore from '#lib/components/desk/DeskExplore.svelte';
	import DeskModes from '#lib/components/desk/DeskModes.svelte';
	import DeskTry from '#lib/components/desk/DeskTry.svelte';
	import Seo from '#lib/components/Seo.svelte';
	import { deskTrainerChecked } from '#lib/content/desk-controls.js';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const modeOf = (url: { searchParams: { get(key: string): string | null } }) => {
		const m = url.searchParams.get('mode');
		return m === 'try' || m === 'check' ? m : 'explore';
	};
	let mode = $state(modeOf(page.url));
	// A link inside the page (the drill's "worth another look" opens a control in Explore) is a
	// real navigation to the same page, so the mode follows the address again.
	afterNavigate(({ to }) => {
		if (to?.url) mode = modeOf(to.url);
	});
</script>

<Seo title="Sound desk" noindex />

<div class="page-wrap page-col">
	<AcademyHeader
		current="/my/learn/paths"
		title="Sound desk"
		lede="Look round the sound desk one control at a time, try the gain, EQ and fader, then check yourself if you like."
		status={deskTrainerChecked ? undefined : 'Being checked against the booth'}
	/>
	<DeskModes bind:mode />
	{#if mode === 'try'}
		<DeskTry />
	{:else if mode === 'check'}
		<DeskCheck set={data.set} plays={data.plays} />
	{:else}
		{#key page.url.searchParams.get('c')}
			<DeskExplore set={data.set} start={page.url.searchParams.get('c')} />
		{/key}
	{/if}
</div>
